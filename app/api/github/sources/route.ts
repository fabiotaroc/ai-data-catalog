import { NextRequest, NextResponse } from 'next/server';
import { Octokit } from '@octokit/rest';
import yaml from 'js-yaml';

// Type definitions
interface ColumnDefinition {
  name: string;
  description: string;
  type: string;
  tests: any[];
}

interface TableDefinition {
  name: string;
  description: string;
  columns: ColumnDefinition[];
  tags: any[];
}

// dbt source parser
function parseDbtSource(content: string, fileName: string) {
  try {
    const yamlData = yaml.load(content) as any;
    
    if (!yamlData || !yamlData.sources) {
      return null;
    }

    const parsedSources = [];
    
    for (const source of yamlData.sources) {
      const sourceDefinition = {
        name: source.name,
        schema: source.schema || source.name,
        description: source.description || '',
        fileName,
        tables: [] as TableDefinition[],
        rawYaml: content,
      };

      // Parse tables under this source
      if (source.tables && Array.isArray(source.tables)) {
        for (const table of source.tables) {
          const tableDefinition: TableDefinition = {
            name: table.name,
            description: table.description || '',
            columns: [],
            tags: table.tags || [],
          };

          // Parse columns if they exist
          if (table.columns && Array.isArray(table.columns)) {
            for (const column of table.columns) {
              tableDefinition.columns.push({
                name: column.name,
                description: column.description || '',
                type: column.data_type || 'UNKNOWN',
                tests: column.tests || [],
              });
            }
          }

          sourceDefinition.tables.push(tableDefinition);
        }
      }

      parsedSources.push(sourceDefinition);
    }

    return parsedSources;
  } catch (error) {
    console.error(`Error parsing YAML file ${fileName}:`, error);
    return null;
  }
}

async function fetchSourceFile(octokit: any, owner: string, repo: string, path: string, branch: string) {
  const { data } = await octokit.rest.repos.getContent({
    owner,
    repo,
    path,
    ref: branch,
  });

  if ('content' in data) {
    const content = Buffer.from(data.content, 'base64').toString('utf-8');
    const sources = parseDbtSource(content, data.name);
    
    if (sources) {
      return sources.map(source => ({
        ...source,
        path: path,
        sha: data.sha,
        size: data.size,
        download_url: data.download_url,
      }));
    }
  }
  
  return [];
}

async function fetchAllSources(octokit: any, owner: string, repo: string, searchPaths: string[], branch: string): Promise<any[]> {
  const sources: any[] = [];
  
  async function traverseDirectory(path: string): Promise<void> {
    try {
      const { data: contents } = await octokit.rest.repos.getContent({
        owner,
        repo,
        path,
        ref: branch,
      });

      const items = Array.isArray(contents) ? contents : [contents];
      
      for (const item of items) {
        if (item.type === 'file' && (item.name.endsWith('.yml') || item.name.endsWith('.yaml'))) {
          try {
            const fileSources = await fetchSourceFile(octokit, owner, repo, item.path, branch);
            sources.push(...fileSources);
          } catch (error) {
            console.error(`Error parsing source file ${item.name}:`, error);
          }
        } else if (item.type === 'dir') {
          await traverseDirectory(item.path);
        }
      }
    } catch (error: any) {
      if (error.status !== 404) {
        console.error(`Error traversing directory ${path}:`, error);
      }
    }
  }

  // Search common dbt source locations
  for (const searchPath of searchPaths) {
    await traverseDirectory(searchPath);
  }

  return sources;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const owner = searchParams.get('owner');
    const repo = searchParams.get('repo');
    const branch = searchParams.get('branch') || 'main';
    const token = searchParams.get('token');
    const sourcePath = searchParams.get('path');

    if (!owner || !repo) {
      return NextResponse.json(
        { error: 'Missing owner or repo parameter' },
        { status: 400 }
      );
    }

    if (!token) {
      return NextResponse.json(
        { error: 'Missing GitHub token' },
        { status: 400 }
      );
    }

    const octokit = new Octokit({
      auth: token,
    });

    // Common paths where dbt sources are located
    const searchPaths = ['models', 'models/sources', 'dbt_packages'];

    if (sourcePath) {
      // Fetch single source file
      const sources = await fetchSourceFile(octokit, owner, repo, sourcePath, branch);
      return NextResponse.json({ sources });
    } else {
      // Fetch all sources
      const sources = await fetchAllSources(octokit, owner, repo, searchPaths, branch);
      return NextResponse.json({ 
        sources,
        count: sources.length,
        repository: `${owner}/${repo}`,
        branch,
      });
    }
  } catch (error: any) {
    console.error('Error fetching GitHub sources:', error);
    return NextResponse.json(
      { error: 'Failed to fetch dbt sources', details: error.message },
      { status: 500 }
    );
  }
} 
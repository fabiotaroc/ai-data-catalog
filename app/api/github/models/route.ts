import { NextRequest, NextResponse } from 'next/server';
import { Octokit } from '@octokit/rest';

// Simple dbt model parser
function parseDbtModel(content: string, fileName: string) {
  const lines = content.split('\n');
  const model = {
    name: fileName.replace('.sql', ''),
    fileName,
    description: '',
    columns: [] as Array<{ name: string; description: string; type?: string }>,
    dependencies: [] as string[],
    materializations: '',
    tags: [] as string[],
    rawSql: content,
  };

  let inConfig = false;
  let inDescription = false;
  let inColumns = false;
  let currentIndent = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    // Parse config block
    if (line.includes('{{') && line.includes('config(')) {
      inConfig = true;
      continue;
    }
    if (inConfig && line.includes('}}')) {
      inConfig = false;
      continue;
    }
    if (inConfig) {
      if (line.includes('materialized')) {
        const match = line.match(/materialized\s*=\s*['"]([^'"]+)['"]/);
        if (match) model.materializations = match[1];
      }
      if (line.includes('tags')) {
        const match = line.match(/tags\s*=\s*\[([^\]]+)\]/);
        if (match) {
          model.tags = match[1].split(',').map(tag => tag.trim().replace(/['"]/g, ''));
        }
      }
    }

    // Parse description in YAML front matter or comments
    if (line.startsWith('--') && line.toLowerCase().includes('description')) {
      model.description = line.replace(/^--\s*description:?\s*/i, '');
    }

    // Parse dependencies (FROM and JOIN clauses)
    if (line.match(/(?:from|join)\s+(?:{{?\s*)?ref\s*\(\s*['"]([^'"]+)['"]\s*\)/i)) {
      const match = line.match(/(?:from|join)\s+(?:{{?\s*)?ref\s*\(\s*['"]([^'"]+)['"]\s*\)/i);
      if (match && !model.dependencies.includes(match[1])) {
        model.dependencies.push(match[1]);
      }
    }

    // Basic column extraction from SELECT statements
    if (line.match(/^\s*\w+\s*(?:as\s+\w+)?\s*[,\s]*$/i) && !line.includes('from') && !line.includes('where')) {
      const columnMatch = line.match(/^\s*(\w+)(?:\s+as\s+(\w+))?\s*[,\s]*$/i);
      if (columnMatch) {
        const columnName = columnMatch[2] || columnMatch[1];
        if (!model.columns.find(col => col.name === columnName)) {
          model.columns.push({
            name: columnName,
            description: '',
          });
        }
      }
    }
  }

  return model;
}

async function fetchModelFile(octokit: any, owner: string, repo: string, path: string, branch: string) {
  const { data } = await octokit.rest.repos.getContent({
    owner,
    repo,
    path,
    ref: branch,
  });

  if ('content' in data) {
    const content = Buffer.from(data.content, 'base64').toString('utf-8');
    return parseDbtModel(content, data.name);
  }
  
  throw new Error('File not found or is a directory');
}

async function fetchAllModels(octokit: any, owner: string, repo: string, modelsPath: string, branch: string): Promise<any[]> {
  const models: any[] = [];
  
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
        if (item.type === 'file' && item.name.endsWith('.sql')) {
          try {
            const model = await fetchModelFile(octokit, owner, repo, item.path, branch);
            models.push({
              ...model,
              path: item.path,
              sha: item.sha,
              size: item.size,
              download_url: item.download_url,
            });
          } catch (error) {
            console.error(`Error parsing model ${item.name}:`, error);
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

  await traverseDirectory(modelsPath);
  return models;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const owner = searchParams.get('owner');
    const repo = searchParams.get('repo');
    const branch = searchParams.get('branch') || 'main';
    const token = searchParams.get('token');
    const modelPath = searchParams.get('path');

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

    const modelsPath = 'models';

    if (modelPath) {
      // Fetch single model
      const model = await fetchModelFile(octokit, owner, repo, modelPath, branch);
      return NextResponse.json({ model });
    } else {
      // Fetch all models
      const models = await fetchAllModels(octokit, owner, repo, modelsPath, branch);
      return NextResponse.json({ 
        models,
        count: models.length,
        repository: `${owner}/${repo}`,
        branch,
      });
    }
  } catch (error: any) {
    console.error('Error fetching GitHub models:', error);
    return NextResponse.json(
      { error: 'Failed to fetch dbt models', details: error.message },
      { status: 500 }
    );
  }
} 
import { NextRequest, NextResponse } from 'next/server';
import { Octokit } from '@octokit/rest';

interface GitHubError extends Error {
  status?: number;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const owner = searchParams.get('owner');
    const repo = searchParams.get('repo');
    const branch = searchParams.get('branch') || 'main';
    const token = searchParams.get('token');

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

    // Get repository information
    const { data: repoData } = await octokit.rest.repos.get({
      owner,
      repo,
    });

    // Get the contents of the models directory
    const modelsPath = 'models';
    
    try {
      const { data: contents } = await octokit.rest.repos.getContent({
        owner,
        repo,
        path: modelsPath,
        ref: branch,
      });

      return NextResponse.json({
        repository: {
          name: repoData.name,
          full_name: repoData.full_name,
          description: repoData.description,
          html_url: repoData.html_url,
          updated_at: repoData.updated_at,
          default_branch: repoData.default_branch,
        },
        models_found: Array.isArray(contents) ? contents.length : 0,
        contents: Array.isArray(contents) ? contents : [contents],
      });
    } catch (error: unknown) {
      const gitHubError = error as GitHubError;
      if (gitHubError.status === 404) {
        return NextResponse.json({
          repository: {
            name: repoData.name,
            full_name: repoData.full_name,
            description: repoData.description,
            html_url: repoData.html_url,
            updated_at: repoData.updated_at,
            default_branch: repoData.default_branch,
          },
          models_found: 0,
          contents: [],
          warning: `No '${modelsPath}' directory found in the repository`,
        });
      }
      throw error;
    }
  } catch (error: unknown) {
    console.error('Error fetching GitHub repo:', error);
    return NextResponse.json(
      { error: 'Failed to fetch repository information', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
} 
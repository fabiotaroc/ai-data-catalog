import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { supabaseAdmin } from '@/lib/supabase';
import { DbtModel } from '@/data/mockData';

// Ensure user exists in database
async function ensureUser(clerkUserId: string, email?: string, name?: string) {
  const { data: existingUser } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('clerk_id', clerkUserId)
    .single();

  if (existingUser) {
    return existingUser;
  }

  const { data: newUser, error } = await supabaseAdmin
    .from('users')
    .insert({
      clerk_id: clerkUserId,
      email,
      name,
    })
    .select('id')
    .single();

  if (error) {
    console.error('Error creating user:', error);
    throw new Error('Failed to create user');
  }

  return newUser;
}

// Convert GitHub dbt model data to our database format
function convertToDbModel(githubModel: any, repository: string, branch: string, userId: string, repositoryId: string) {
  return {
    user_id: userId,
    repository_id: repositoryId,
    model_id: `${repository.replace('/', '_')}_${githubModel.name}`,
    name: githubModel.name,
    file_name: githubModel.fileName,
    description: githubModel.description || '',
    path: githubModel.path,
    sha: githubModel.sha,
    materializations: githubModel.materializations || 'table',
    tags: githubModel.tags || [],
    dependencies: githubModel.dependencies || [],
    columns: githubModel.columns || [],
    raw_sql: githubModel.rawSql || '',
    repository,
    branch,
  };
}

// Convert GitHub dbt source data to our database format
function convertToDbSource(githubSource: any, repository: string, branch: string, userId: string, repositoryId: string) {
  return {
    user_id: userId,
    repository_id: repositoryId,
    source_id: `${repository.replace('/', '_')}_${githubSource.name}`,
    name: githubSource.name,
    schema_name: githubSource.schema,
    description: githubSource.description || '',
    file_name: githubSource.fileName,
    path: githubSource.path,
    sha: githubSource.sha,
    tables: githubSource.tables || [],
    raw_yaml: githubSource.rawYaml || '',
    repository,
    branch,
  };
}

export async function POST(request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    
    if (!clerkUserId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const { models, sources, repository, branch, owner, repo } = await request.json();
    
    if (!models || !Array.isArray(models)) {
      return NextResponse.json(
        { error: 'Invalid models data' },
        { status: 400 }
      );
    }

    // Ensure user exists in database
    const user = await ensureUser(clerkUserId);

    // Create or update repository record
    const { data: repositoryRecord, error: repoError } = await supabaseAdmin
      .from('user_repositories')
      .upsert({
        user_id: user.id,
        owner,
        repo,
        branch,
        models_path: 'models',
        last_sync: new Date().toISOString(),
      }, {
        onConflict: 'user_id,owner,repo,branch'
      })
      .select('id')
      .single();

    if (repoError) {
      console.error('Error upserting repository:', repoError);
      return NextResponse.json(
        { error: 'Failed to update repository record' },
        { status: 500 }
      );
    }

    // Delete existing models and sources from the same repository
    await Promise.all([
      supabaseAdmin
        .from('dbt_models')
        .delete()
        .eq('user_id', user.id)
        .eq('repository_id', repositoryRecord.id),
      supabaseAdmin
        .from('dbt_sources')
        .delete()
        .eq('user_id', user.id)
        .eq('repository_id', repositoryRecord.id)
    ]);

    // Convert and insert new models
    const dbModels = models.map((model: any) => 
      convertToDbModel(model, repository, branch, user.id, repositoryRecord.id)
    );

    // Convert and insert new sources
    const dbSources = (sources || []).map((source: any) => 
      convertToDbSource(source, repository, branch, user.id, repositoryRecord.id)
    );

    const insertPromises = [];

    if (dbModels.length > 0) {
      insertPromises.push(
        supabaseAdmin
          .from('dbt_models')
          .insert(dbModels)
      );
    }

    if (dbSources.length > 0) {
      insertPromises.push(
        supabaseAdmin
          .from('dbt_sources')
          .insert(dbSources)
      );
    }

    if (insertPromises.length > 0) {
      const results = await Promise.all(insertPromises);
      
      for (const result of results) {
        if (result.error) {
          console.error('Error inserting data:', result.error);
          return NextResponse.json(
            { error: 'Failed to store dbt data' },
            { status: 500 }
          );
        }
      }
    }

    return NextResponse.json({
      success: true,
      modelCount: dbModels.length,
      sourceCount: dbSources.length,
      totalCount: dbModels.length + dbSources.length,
      lastSync: new Date().toISOString(),
      message: `Successfully stored ${dbModels.length} dbt models and ${dbSources.length} source definitions`,
    });
  } catch (error: any) {
    console.error('Error storing dbt models:', error);
    return NextResponse.json(
      { error: 'Failed to store dbt models', details: error.message },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    
    if (!clerkUserId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const repository = searchParams.get('repository');
    
    // Ensure user exists in database
    const user = await ensureUser(clerkUserId);

    // Fetch both models and sources
    let modelsQuery = supabaseAdmin
      .from('dbt_models')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    let sourcesQuery = supabaseAdmin
      .from('dbt_sources')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    
    if (repository) {
      modelsQuery = modelsQuery.eq('repository', repository);
      sourcesQuery = sourcesQuery.eq('repository', repository);
    }

    const [{ data: models, error: modelsError }, { data: sources, error: sourcesError }] = await Promise.all([
      modelsQuery,
      sourcesQuery
    ]);

    if (modelsError) {
      console.error('Error fetching models:', modelsError);
      return NextResponse.json(
        { error: 'Failed to fetch stored models' },
        { status: 500 }
      );
    }

    if (sourcesError) {
      console.error('Error fetching sources:', sourcesError);
      return NextResponse.json(
        { error: 'Failed to fetch stored sources' },
        { status: 500 }
      );
    }

    // Convert back to frontend format
    const formattedModels = models?.map((model: any): DbtModel => ({
      id: model.model_id,
      name: model.name,
      fileName: model.file_name,
      description: model.description,
      path: model.path,
      sha: model.sha,
      materializations: model.materializations,
      tags: model.tags,
      dependencies: model.dependencies,
      columns: model.columns,
      rawSql: model.raw_sql,
      lastUpdated: model.updated_at,
      repository: model.repository,
      branch: model.branch,
    })) || [];

    const formattedSources = sources?.map((source: any) => ({
      id: source.source_id,
      name: source.name,
      schema: source.schema_name,
      description: source.description,
      fileName: source.file_name,
      path: source.path,
      sha: source.sha,
      tables: source.tables,
      rawYaml: source.raw_yaml,
      lastUpdated: source.updated_at,
      repository: source.repository,
      branch: source.branch,
    })) || [];

    // Get last sync time
    const { data: repoData } = await supabaseAdmin
      .from('user_repositories')
      .select('last_sync')
      .eq('user_id', user.id)
      .order('last_sync', { ascending: false })
      .limit(1)
      .single();

    return NextResponse.json({
      models: formattedModels,
      sources: formattedSources,
      modelCount: formattedModels.length,
      sourceCount: formattedSources.length,
      totalCount: formattedModels.length + formattedSources.length,
      lastSync: repoData?.last_sync || null,
    });
  } catch (error: any) {
    console.error('Error fetching stored models:', error);
    return NextResponse.json(
      { error: 'Failed to fetch stored models', details: error.message },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    
    if (!clerkUserId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const repository = searchParams.get('repository');
    
    // Ensure user exists in database
    const user = await ensureUser(clerkUserId);

    if (repository) {
      // Delete models and sources from specific repository
      const deletePromises = [
        supabaseAdmin
          .from('dbt_models')
          .delete()
          .eq('user_id', user.id)
          .eq('repository', repository),
        supabaseAdmin
          .from('dbt_sources')
          .delete()
          .eq('user_id', user.id)
          .eq('repository', repository)
      ];

      const results = await Promise.all(deletePromises);

      for (const result of results) {
        if (result.error) {
          console.error('Error deleting data:', result.error);
          return NextResponse.json(
            { error: 'Failed to delete data' },
            { status: 500 }
          );
        }
      }

      return NextResponse.json({
        success: true,
        message: `Removed models and sources from repository ${repository}`,
      });
    } else {
      // Delete all models and sources for user
      const deletePromises = [
        supabaseAdmin
          .from('dbt_models')
          .delete()
          .eq('user_id', user.id),
        supabaseAdmin
          .from('dbt_sources')
          .delete()
          .eq('user_id', user.id)
      ];

      const results = await Promise.all(deletePromises);

      for (const result of results) {
        if (result.error) {
          console.error('Error deleting data:', result.error);
          return NextResponse.json(
            { error: 'Failed to delete data' },
            { status: 500 }
          );
        }
      }

      return NextResponse.json({
        success: true,
        message: 'Removed all stored models and sources',
      });
    }
  } catch (error: any) {
    console.error('Error deleting stored models:', error);
    return NextResponse.json(
      { error: 'Failed to delete stored models', details: error.message },
      { status: 500 }
    );
  }
} 
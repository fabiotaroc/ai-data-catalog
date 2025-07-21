import { NextRequest, NextResponse } from 'next/server';
import { DbtModel } from '@/data/mockData';

// In-memory storage for demo purposes
// In production, this would be a database (PostgreSQL, MongoDB, etc.)
let storedModels: DbtModel[] = [];
let lastSyncTime: string | null = null;

// Convert GitHub dbt model data to our internal format
function convertToInternalModel(githubModel: any, repository: string, branch: string): DbtModel {
  return {
    id: `${repository.replace('/', '_')}_${githubModel.name}`,
    name: githubModel.name,
    fileName: githubModel.fileName,
    description: githubModel.description || '',
    path: githubModel.path,
    sha: githubModel.sha,
    materializations: githubModel.materializations || 'table',
    tags: githubModel.tags || [],
    dependencies: githubModel.dependencies || [],
    columns: githubModel.columns || [],
    rawSql: githubModel.rawSql || '',
    lastUpdated: new Date().toISOString(),
    repository,
    branch,
  };
}

export async function POST(request: NextRequest) {
  try {
    const { models, repository, branch } = await request.json();
    
    if (!models || !Array.isArray(models)) {
      return NextResponse.json(
        { error: 'Invalid models data' },
        { status: 400 }
      );
    }

    // Remove existing models from the same repository
    storedModels = storedModels.filter(model => model.repository !== repository);

    // Add new models
    const newModels = models.map((model: any) => 
      convertToInternalModel(model, repository, branch)
    );
    
    storedModels.push(...newModels);
    lastSyncTime = new Date().toISOString();

    return NextResponse.json({
      success: true,
      count: newModels.length,
      lastSync: lastSyncTime,
      message: `Successfully stored ${newModels.length} dbt models`,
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
    const { searchParams } = new URL(request.url);
    const repository = searchParams.get('repository');
    
    let filteredModels = storedModels;
    
    if (repository) {
      filteredModels = storedModels.filter(model => model.repository === repository);
    }

    return NextResponse.json({
      models: filteredModels,
      count: filteredModels.length,
      lastSync: lastSyncTime,
      totalCount: storedModels.length,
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
    const { searchParams } = new URL(request.url);
    const repository = searchParams.get('repository');
    
    if (repository) {
      const beforeCount = storedModels.length;
      storedModels = storedModels.filter(model => model.repository !== repository);
      const removedCount = beforeCount - storedModels.length;
      
      return NextResponse.json({
        success: true,
        removedCount,
        message: `Removed ${removedCount} models from repository ${repository}`,
      });
    } else {
      // Clear all models
      const removedCount = storedModels.length;
      storedModels = [];
      lastSyncTime = null;
      
      return NextResponse.json({
        success: true,
        removedCount,
        message: `Removed all ${removedCount} stored models`,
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
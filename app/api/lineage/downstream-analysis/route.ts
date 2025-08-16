import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { supabaseAdmin } from '@/lib/supabase';
import { ensureUserExists } from '@/lib/user-utils';

interface DownstreamDependency {
  id: string;
  name: string;
  type: 'dbt_model' | 'dashboard' | 'report' | 'api_endpoint';
  description: string;
  repository?: string;
  path?: string;
  materializations?: string;
  lastUpdated: string;
  dependencyType: 'direct' | 'indirect';
  dependencyPath?: string[];
  impact: 'high' | 'medium' | 'low';
  owners?: string[];
  tags?: string[];
}

interface DownstreamImpactAnalysis {
  totalDownstream: number;
  directDependencies: number;
  indirectDependencies: number;
  criticalDependencies: number;
  lastImpactAnalysis: string;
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

    const { database, modelName } = await request.json();
    
    if (!modelName) {
      return NextResponse.json(
        { error: 'Missing required parameter: modelName' },
        { status: 400 }
      );
    }

    // Ensure user exists in database
    const userId = await ensureUserExists(clerkUserId);
    
    if (!userId) {
      return NextResponse.json(
        { error: 'Failed to get user' },
        { status: 500 }
      );
    }

    const dependencies: DownstreamDependency[] = [];

    // 1. Find direct dbt model dependencies (models that reference this model)
    const directDbtDeps = await findDirectDbtDependencies(userId, modelName);
    dependencies.push(...directDbtDeps);

    // 2. Find indirect dependencies through dependency chains
    const indirectDbtDeps = await findIndirectDbtDependencies(userId, modelName, directDbtDeps);
    dependencies.push(...indirectDbtDeps);

    // 3. Find usage in SQL queries (potential external dependencies)
    const sqlUsageDeps = await findSQLUsageDependencies(userId, modelName);
    dependencies.push(...sqlUsageDeps);

    // Remove duplicates
    const uniqueDependencies = dependencies.filter((dep, index, self) => 
      index === self.findIndex(d => d.id === dep.id)
    );

    // Calculate impact analysis
    const impactAnalysis: DownstreamImpactAnalysis = {
      totalDownstream: uniqueDependencies.length,
      directDependencies: uniqueDependencies.filter(d => d.dependencyType === 'direct').length,
      indirectDependencies: uniqueDependencies.filter(d => d.dependencyType === 'indirect').length,
      criticalDependencies: uniqueDependencies.filter(d => d.impact === 'high').length,
      lastImpactAnalysis: new Date().toISOString(),
    };

    return NextResponse.json({
      success: true,
      dependencies: uniqueDependencies,
      impactAnalysis,
      metadata: {
        searchedModel: modelName,
        analysisDepth: 'full',
        analysisTimestamp: new Date().toISOString(),
      }
    });

  } catch (error: any) {
    console.error('Downstream analysis error:', error);
    return NextResponse.json(
      { error: 'Failed to analyze downstream dependencies', details: error.message },
      { status: 500 }
    );
  }
}

async function findDirectDbtDependencies(userId: string, modelName: string): Promise<DownstreamDependency[]> {
  const dependencies: DownstreamDependency[] = [];

  try {
    // Find models that directly reference this model in their dependencies
    const { data: models, error } = await supabaseAdmin
      .from('dbt_models')
      .select('*')
      .eq('user_id', userId)
      .contains('dependencies', [modelName]);

    if (error) {
      console.error('Error finding direct dbt dependencies:', error);
      return dependencies;
    }

    models?.forEach((model: any) => {
      // Determine impact based on model characteristics
      let impact: 'high' | 'medium' | 'low' = 'medium';
      
      if (model.materializations === 'table' || model.name.includes('fact_') || model.name.includes('dim_')) {
        impact = 'high';
      } else if (model.materializations === 'view' || model.name.includes('staging_')) {
        impact = 'low';
      }

      dependencies.push({
        id: `direct_dbt_${model.id}`,
        name: model.name,
        type: 'dbt_model',
        description: model.description || `dbt model that depends on ${modelName}`,
        repository: model.repository,
        path: model.path,
        materializations: model.materializations,
        lastUpdated: model.updated_at,
        dependencyType: 'direct',
        impact,
        owners: [model.repository?.split('/')[0] || 'unknown'],
        tags: model.tags || [],
      });
    });

  } catch (error) {
    console.error('Error in findDirectDbtDependencies:', error);
  }

  return dependencies;
}

async function findIndirectDbtDependencies(userId: string, modelName: string, directDeps: DownstreamDependency[]): Promise<DownstreamDependency[]> {
  const dependencies: DownstreamDependency[] = [];

  try {
    // For each direct dependency, find what depends on it (2 levels deep)
    for (const directDep of directDeps) {
      if (directDep.type === 'dbt_model') {
        const { data: indirectModels, error } = await supabaseAdmin
          .from('dbt_models')
          .select('*')
          .eq('user_id', userId)
          .contains('dependencies', [directDep.name]);

        if (!error && indirectModels) {
          indirectModels.forEach((model: any) => {
            // Avoid circular references
            if (model.name !== modelName && !directDeps.some(d => d.name === model.name)) {
              dependencies.push({
                id: `indirect_dbt_${model.id}`,
                name: model.name,
                type: 'dbt_model',
                description: model.description || `dbt model indirectly dependent on ${modelName}`,
                repository: model.repository,
                path: model.path,
                materializations: model.materializations,
                lastUpdated: model.updated_at,
                dependencyType: 'indirect',
                dependencyPath: [modelName, directDep.name, model.name],
                impact: 'medium',
                owners: [model.repository?.split('/')[0] || 'unknown'],
                tags: model.tags || [],
              });
            }
          });
        }
      }
    }

  } catch (error) {
    console.error('Error in findIndirectDbtDependencies:', error);
  }

  return dependencies;
}

async function findSQLUsageDependencies(userId: string, modelName: string): Promise<DownstreamDependency[]> {
  const dependencies: DownstreamDependency[] = [];

  try {
    // Search for SQL patterns that might indicate external usage
    const { data: models, error } = await supabaseAdmin
      .from('dbt_models')
      .select('*')
      .eq('user_id', userId)
      .ilike('raw_sql', `%${modelName}%`);

    if (error) {
      console.error('Error finding SQL usage dependencies:', error);
      return dependencies;
    }

    models?.forEach((model: any, index: number) => {
      const sql = model.raw_sql?.toLowerCase() || '';
      const targetModelName = modelName.toLowerCase();
      
      // Check if the SQL contains references that suggest different types of usage
      if (sql.includes(targetModelName)) {
        let type: 'dbt_model' | 'dashboard' | 'report' | 'api_endpoint' = 'dbt_model';
        let impact: 'high' | 'medium' | 'low' = 'low';
        
        // Detect potential dashboard/reporting usage patterns
        if (sql.includes('dashboard') || sql.includes('report') || sql.includes('viz')) {
          type = 'dashboard';
          impact = 'high';
        } else if (sql.includes('api') || sql.includes('endpoint') || sql.includes('export')) {
          type = 'api_endpoint';
          impact = 'medium';
        }

        // Only add if not already found as direct dependency
        const existingDep = dependencies.find(d => d.name === model.name);
        if (!existingDep) {
          dependencies.push({
            id: `sql_usage_${model.id}_${index}`,
            name: model.name,
            type,
            description: `References ${modelName} in SQL transformations`,
            repository: model.repository,
            path: model.path,
            materializations: model.materializations,
            lastUpdated: model.updated_at,
            dependencyType: 'direct',
            impact,
            owners: [model.repository?.split('/')[0] || 'unknown'],
            tags: model.tags || [],
          });
        }
      }
    });

  } catch (error) {
    console.error('Error in findSQLUsageDependencies:', error);
  }

  return dependencies;
}

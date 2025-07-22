## **Technology Requirements**

**1. AI Agent & Tooling Architecture**

- **AI Agent**:
    - Core LLM for intent parsing + prompt orchestration.
    - RAG using vector store of metadata docs.
- **Tools**:
    1. **Metadata Catalog Connector**
        - Read schemas/tables/views from Snowflake, BigQuery, Hive, information_schema. etc. (Like Cursor read_file but just for metadata)
    2. **ETL Job Explorer**
        - Parse Airflow/DAGs, dbt manifests to expose model definitions.
    3. **Catalog reader**
        - RAG data catalog + existing docs / files when needed for metadata
    4. **SQL generator**
        - Constructs appropriate SQL query to explore tables/columns and get samples to understand what's inside
    5. **Query Executor**
        - Secure sandbox to run SQL against a user-specified warehouse, return samples or counts.

**2. Embedded data catalog**

- Collection of datasets and column definition, nice UI
- Updatable and readable by both AI and human

**2. Natural-Language Query Engine**

- **Intent Classification**: Map free-form prompts to tool invocations (e.g. search_metadata(), run_query()). Like cursor architecture: read_file, write_code, etc
- **Entity Extraction**: Recognize table names, column names, example values ("'XYZ-123'").
- **Follow-Up Context**: Maintain session memory to resolve pronouns or implicit references.
- **Learning:** add successful chat summary to permanent memory/context/docs

**3. Retrieval & Indexing**

- **Vector Store**: Embed table/column descriptions, lineage docs, ETL code comments. → hybrid search for keywords to catch synonyms
- **Schema Inverter**: Tokenize schemas into searchable documents with context windows.

**4. Query Execution Sandbox**

- **Security**: Read-only roles; query limits and timeouts.
- **Result Handling**:
    - Sample rows for inspection.
    - Aggregations (COUNT, DISTINCT) when full samples are large.

**5. UI & Interaction Layer**

- **Chat Interface**: Text area + optional autocomplete for known table/column hints.
- **Results Panel**:
    - Metadata hits with preview links.
    - Query results embedded (tables, counts).

**6. Feedback & Learning**

- **Correction Capture**: Users can flag wrong results or refine intent ("No, I meant active users only").
- **Adaptive Prompts**: Fine-tune entity mapping and query templates based on usage logs.

## **GitHub Integration Setup**

The application now supports GitHub integration to automatically sync dbt models from your repositories. Follow these steps to get started:

### **1. Environment Configuration**

Create a `.env.local` file in your project root with the following variables:

```bash
# Clerk Authentication (already configured)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_
CLERK_SECRET_KEY=sk_test_

# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url_here
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here

# GitHub Integration Configuration
GITHUB_TOKEN=your_github_personal_access_token_here
GITHUB_OWNER=your-github-username-or-org
GITHUB_REPO=your-dbt-repo-name
GITHUB_BRANCH=main

# dbt Models Configuration
DBT_MODELS_PATH=models
DBT_DOCS_PATH=target
```

### **2. Supabase Database Setup**

1. **Create a Supabase Project:**
   - Go to [supabase.com](https://supabase.com)
   - Click "New Project" and create your project
   - Note down your project URL and API keys

2. **Run Database Schema:**
   - In your Supabase dashboard, go to SQL Editor
   - Copy and paste the contents of `database/schema.sql`
   - Run the SQL to create all necessary tables

3. **Get Your Supabase Credentials:**
   - **Project URL**: Found in Settings > General
   - **Anon Key**: Found in Settings > API
   - **Service Role Key**: Found in Settings > API (keep this secret!)

4. **Update Environment Variables:**
   - Replace the placeholder values in `.env.local` with your actual Supabase credentials

### **3. GitHub Personal Access Token**

1. Go to [GitHub Settings > Personal Access Tokens](https://github.com/settings/tokens)
2. Click "Generate new token (classic)"
3. Give it a descriptive name like "AI Data Catalog Integration"
4. Select the following permissions:
   - `repo` (Full control of private repositories)
   - `public_repo` (Access to public repositories)
5. Click "Generate token" and copy the token
6. Use this token in the GitHub Settings form in the app

### **4. Configure Repository**

1. Navigate to Settings in the application
2. Enter your GitHub repository details:
   - **Repository Owner**: Your GitHub username or organization name
   - **Repository Name**: The name of your dbt repository
   - **Branch**: The branch containing your dbt models (usually `main`)
   - **Models Path**: Path to your dbt models directory (usually `models`)
   - **GitHub Token**: Your personal access token
3. Click "Test Connection" to verify the integration
4. Click "Sync Models" to import your dbt models

### **5. Database Features**

With Supabase integration, your app now provides:

- **Persistent Storage**: dbt models are saved to your database and persist between sessions
- **User-Specific Data**: Each user's models are private and secure
- **Multi-Repository Support**: Users can connect multiple GitHub repositories
- **Sync History**: Track when models were last synced
- **Performance**: Fast queries with proper indexing
- **Security**: Row-level security ensures data isolation between users

### **6. Features**

The GitHub integration provides:

- **Automatic dbt Model Discovery**: Scans your repository for `.sql` files in the models directory
- **Metadata Extraction**: Parses dbt model configurations, descriptions, tags, and dependencies
- **SQL Code Access**: Full SQL model definitions available in the catalog
- **Lineage Tracking**: Automatic detection of model dependencies through `ref()` calls
- **Real-time Sync**: Manual sync with your GitHub repository
- **GitHub Links**: Direct links to view model files on GitHub

### **7. Supported dbt Features**

The parser currently supports:

- Model configurations (`materialized`, `tags`)
- Model descriptions (in comments)
- Column definitions
- Dependencies via `ref()` calls
- Basic materialization settings
- Model tags and metadata

### **8. Next Steps**

After setting up GitHub integration:

1. Sync your dbt models from the Settings page
2. Browse integrated models in the Data Catalog
3. View model details, SQL code, and dependencies
4. Use the AI Assistant to query your dbt models and understand lineage
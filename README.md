# AI Data Catalog

A modern, AI-powered data catalog that automatically discovers, documents, and helps you explore your data infrastructure. Connect your databases, sync dbt models from GitHub, and get intelligent insights about your data landscape.

## **Key Features**

### **🔍 Intelligent Data Discovery**
- **Natural Language Queries**: Ask questions about your data in plain English
- **Smart Search**: Find tables, columns, and models across your entire data stack
- **AI-Powered Insights**: Get explanations of data relationships and business logic

### **📊 Multi-Source Integration**
- **Database Connectivity**: Connect to PostgreSQL, MySQL, Snowflake, BigQuery, and more
- **dbt Integration**: Automatic model discovery and lineage from GitHub repositories
- **Real-Time Sync**: Keep metadata up-to-date with your actual database schemas

### **🏗️ Enhanced Data Catalog**
- **Column-Level Metadata**: Detailed information about data types, constraints, and quality
- **Data Quality Metrics**: Null counts, distinct values, and completeness scores
- **Enhanced dbt Models**: Merge dbt documentation with real database metadata
- **Interactive Lineage**: Visual representation of data dependencies and transformations

### **🔐 Enterprise-Ready**
- **Secure Connections**: Encrypted database credentials and secure authentication
- **User Isolation**: Private workspaces for each user with row-level security
- **Access Control**: Granular permissions and connection management

## **Technology Requirements**

**1. AI Agent & Tooling Architecture**

- **AI Agent**:
    - Core LLM for intent parsing + prompt orchestration.
    - RAG using vector store of metadata docs.
- **Tools**:
    1. **Database Connector**
        - Direct connection to PostgreSQL, MySQL, Snowflake, BigQuery, etc.
        - Read schemas/tables/views from information_schema and system catalogs
        - Secure credential management with encryption
    2. **Column Metadata Extractor**
        - Real-time schema analysis and metadata collection
        - Data quality profiling (null counts, distinct values, etc.)
        - Automatic data type detection and constraint analysis
    3. **ETL Job Explorer**
        - Parse Airflow/DAGs, dbt manifests to expose model definitions.
        - Enhanced dbt model matching with actual database tables
    4. **Catalog reader**
        - RAG data catalog + existing docs / files when needed for metadata
    5. **SQL generator**
        - Constructs appropriate SQL query to explore tables/columns and get samples to understand what's inside
    6. **Query Executor**
        - Secure sandbox to run SQL against a user-specified warehouse, return samples or counts.

**2. Enhanced Data Catalog**

- **Unified View**: Combines dbt models with real database metadata
- **Column Details**: Data types, constraints, quality metrics, and business definitions
- **Enhanced Models**: dbt models enriched with actual database column information
- **Smart Matching**: Automatic detection of dbt model output tables
- **Real-Time Sync**: Keep catalog synchronized with database changes

**3. Natural-Language Query Engine**

- **Intent Classification**: Map free-form prompts to tool invocations (e.g. search_metadata(), run_query()).
- **Entity Extraction**: Recognize table names, column names, example values ("'XYZ-123'").
- **Follow-Up Context**: Maintain session memory to resolve pronouns or implicit references.
- **Learning:** Add successful chat summary to permanent memory/context/docs

**4. Database Integration & Security**

- **Multi-Database Support**: PostgreSQL, MySQL, Snowflake, BigQuery, SQL Server, and more
- **Encrypted Credentials**: All database passwords encrypted at rest
- **Connection Testing**: Validate connections before saving
- **Schema Detection**: Automatic discovery of tables, views, and materialized views
- **Metadata Sync**: Configurable sync schedules and manual refresh options

**5. Query Execution Sandbox**

- **Security**: Read-only roles; query limits and timeouts.
- **Result Handling**:
    - Sample rows for inspection.
    - Aggregations (COUNT, DISTINCT) when full samples are large.

**6. UI & Interaction Layer**

- **Modern Interface**: Clean, responsive design with dark/light mode support
- **Data Catalog Browser**: Filterable views for all data sources, dbt models, and synced tables
- **Column Detail Views**: Comprehensive column information with quality metrics
- **Connection Management**: Easy setup and management of database connections
- **Enhanced Model Cards**: dbt models with real database metadata integration

**7. Feedback & Learning**

- **Correction Capture**: Users can flag wrong results or refine intent ("No, I meant active users only").
- **Adaptive Prompts**: Fine-tune entity mapping and query templates based on usage logs.

## **Database Connection Setup**

The application supports comprehensive database integration with automatic metadata discovery and synchronization.

### **1. Supported Databases**

- **PostgreSQL** (Primary support with advanced features)
- **MySQL** and **MariaDB**
- **Snowflake**
- **BigQuery** 
- **SQL Server**
- **Oracle** (Basic support)
- Any database with JDBC/ODBC connectivity

### **2. Connection Configuration**

1. **Navigate to Database Connections** in the application
2. **Add New Connection** with the following details:
   - **Connection Name**: Friendly name for identification
   - **Host**: Database server hostname or IP
   - **Port**: Database port (default: 5432 for PostgreSQL)
   - **Database**: Database name to connect to
   - **Username**: Database username with read permissions
   - **Password**: Database password (encrypted and stored securely)
   - **Schema**: Default schema to scan (usually 'public')
   - **SSL Mode**: SSL connection preference (prefer, require, disable)

3. **Test Connection** to verify connectivity
4. **Save and Sync** to begin metadata discovery

### **3. Metadata Synchronization**

The sync process automatically:

- **Discovers Tables**: All tables, views, and materialized views
- **Extracts Columns**: Data types, constraints, defaults, and descriptions
- **Profiles Data Quality**: Null counts, distinct values, and completeness
- **Detects dbt Usage**: Matches tables with dbt model outputs
- **Updates Lineage**: Connects database tables with dbt dependencies

### **4. Enhanced dbt Integration**

- **Smart Model Matching**: Automatically links dbt models with their output tables
- **Enriched Metadata**: Combines dbt documentation with real database schemas
- **Cross-Schema Support**: Handles models deployed to different schemas
- **Enhanced Display**: Models show "(Enhanced)" badge when connected to real data

## **GitHub Integration Setup**

The application now supports GitHub integration to automatically sync dbt models from your repositories.

### **1. Environment Configuration**

Create a `.env.local` file in your project root with the following variables:

```bash
# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_your_key_here
CLERK_SECRET_KEY=sk_test_your_secret_here

# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here

# Encryption Key for Database Credentials
ENCRYPTION_KEY=your_32_character_encryption_key_here

# GitHub Integration Configuration (Optional)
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

### **3. Security Configuration**

1. **Generate Encryption Key:**
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Use this as your `ENCRYPTION_KEY` in `.env.local`

2. **Database Credentials**: All database passwords are encrypted using AES-256-GCM
3. **Row-Level Security**: Supabase RLS ensures users only see their own data

### **4. GitHub Personal Access Token**

1. Go to [GitHub Settings > Personal Access Tokens](https://github.com/settings/tokens)
2. Click "Generate new token (classic)"
3. Give it a descriptive name like "AI Data Catalog Integration"
4. Select the following permissions:
   - `repo` (Full control of private repositories)
   - `public_repo` (Access to public repositories)
5. Click "Generate token" and copy the token

### **5. Application Setup**

1. **Install Dependencies:**
   ```bash
   npm install
   ```

2. **Run Database Migrations:**
   - Import `database/schema.sql` into your Supabase project

3. **Start Development Server:**
   ```bash
   npm run dev
   ```

4. **Configure in Application:**
   - Navigate to Settings in the application
   - Add your GitHub repository details
   - Set up database connections
   - Sync dbt models and database metadata

### **6. Enhanced Features**

With the complete integration, your app provides:

- **Unified Data Catalog**: dbt models enhanced with real database metadata
- **Column-Level Details**: Comprehensive information about every column
- **Data Quality Insights**: Automated profiling and quality metrics
- **Smart Lineage**: Visual representation of data flow and dependencies
- **Real-Time Sync**: Keep your catalog synchronized with actual database state
- **Enhanced Search**: Find data across models, tables, and columns
- **AI-Powered Assistance**: Natural language queries about your data

### **7. Workflow**

1. **Connect Databases**: Add your PostgreSQL, Snowflake, or other database connections
2. **Sync GitHub**: Import dbt models from your repositories
3. **Run Metadata Sync**: Synchronize database schemas with dbt models
4. **Explore Enhanced Catalog**: Browse models with real database metadata
5. **Use AI Assistant**: Ask questions about your data and get intelligent answers

### **8. Supported dbt Features**

The enhanced parser supports:

- **Model Configurations**: `materialized`, `tags`, schemas
- **Model Descriptions**: Comments and YAML documentation
- **Column Definitions**: Types, descriptions, and constraints
- **Dependencies**: `ref()` and `source()` calls
- **Output Table Matching**: Automatic detection of model results in database
- **Cross-Schema Models**: Support for models in different schemas
- **Enhanced Metadata**: Real database information merged with dbt docs

### **9. Database Features**

- **Multi-Database Support**: Connect to various database types
- **Secure Credential Storage**: Encrypted password management
- **Automated Discovery**: Table and column metadata extraction
- **Data Quality Profiling**: Null counts, distinct values, completeness
- **Smart dbt Matching**: Automatic linking of dbt models to database tables
- **Real-Time Sync**: Manual and scheduled metadata updates

This comprehensive setup provides a powerful, AI-driven data catalog that bridges the gap between your dbt documentation and actual database reality, giving you unprecedented visibility into your data infrastructure.
# AI Data Catalog

An intelligent data catalog assistant powered by AI that helps data engineers, analysts, and other team members understand and navigate their organization's data infrastructure.

## Features

### 🤖 AI-Powered Data Assistant
- Interactive chat interface with reasoning capabilities
- Natural language queries about your database schema and metadata
- Intelligent suggestions for related tables and columns

### 🔍 Database Metadata Tools
The AI assistant has access to comprehensive tools for exploring your data:

- **Column Search**: Find columns by name across all connected databases
  - "What type is the user_id column?"
  - "Which tables contain email addresses?"

- **Table Discovery**: Search and list tables with detailed metadata
  - "Show me all user-related tables"
  - "What's in my database?"

- **Schema Overview**: Get high-level database statistics and organization
  - "Give me an overview of my databases"
  - "How many tables are in the public schema?"

- **Table Details**: Comprehensive table analysis including data quality insights
  - "Tell me about the users table"
  - "Show me all columns in the orders table"

- **Relationship Discovery**: Find related tables based on column patterns
  - "What tables are similar to the users table?"
  - "Find tables related to orders"

### 📊 Database Connections
- Connect to PostgreSQL databases
- Secure credential storage with encryption
- Automatic metadata synchronization
- Support for multiple database connections

### 🔗 GitHub Integration
- Sync dbt models and sources from GitHub repositories
- Track data lineage and transformations
- Identify source tables and dbt models

## AI Assistant Capabilities

The AI Data Catalog Assistant can help you with:

### Column and Data Type Questions
- "What's the data type of the created_at column?"
- "Is the email column nullable?"
- "Show me all VARCHAR columns in my database"

### Table Exploration
- "What tables do I have in the sales schema?"
- "Which tables have the most rows?"
- "Show me tables created by dbt"

### Data Quality Insights
- "Which columns have the most null values?"
- "Show me tables with data quality issues"
- "What's the data distribution like in the users table?"

### Relationship and Lineage
- "How is the orders table related to users?"
- "What are the upstream dependencies of this model?"
- "Find all tables that reference customer_id"

## Technology Stack

- **Frontend**: Next.js 15, React 19, Tailwind CSS
- **AI**: Anthropic Claude with AI SDK v5, with reasoning capabilities
- **Database**: Supabase for metadata storage
- **Authentication**: Clerk
- **Database Tools**: 8 specialized tools for metadata exploration

## Getting Started

1. Clone the repository
2. Install dependencies: `npm install`
3. Set up environment variables (see `.env.example`)
4. Run the development server: `npm run dev`
5. Connect your databases and start exploring with the AI assistant!

## AI Tools Available

The assistant has access to these specialized tools:

1. **searchColumnsByName** - Find columns by name with fuzzy matching
2. **getColumnsByTable** - Get all columns for a specific table
3. **searchTablesByName** - Search tables by name with metadata
4. **listAllTables** - List all tables with filtering options
5. **getDatabaseOverview** - High-level database statistics
6. **getSchemaDetails** - Detailed schema information
7. **getTableDetails** - Comprehensive table analysis
8. **findRelatedTables** - Discover table relationships

Each tool provides rich metadata including data types, constraints, row counts, data quality metrics, and more.
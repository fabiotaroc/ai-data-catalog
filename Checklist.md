# Development Checklist

- [x] Clerk Auth (custom domain required for production)
- [x] Supabase Integration
    [x] Connect Database users, github repos (DBT), and sql models (DBT)
    [ ] Connect Database users, github repos (DBT), and sql models (DBT)
- [ ] Connect postgres database itself (metadata: data quality, type, etc.)
    [ ] replace column parsing from raw sql with column inference from database information schema

AI agent
- [ ] Database to store AI chat history


## 1. AI Agent & Tooling Architecture

-   Implement core LLM for intent parsing and prompt orchestration
-   Set up RAG with vector store for metadata docs
-   Build Metadata Catalog Connector
  -   Add support for DBTcloud metadata reading
  -   Add support for BigQuery metadata reading 
  -   Add support for Hive metadata reading
-   Create ETL Job Explorer
  -   Add GitHub SQaL model parser
  -   Add Airflow DAG parser
-   Implement Catalog Reader with RAG capabilities
-   Build SQL Query Generator
-   Create secure Query Executor sandbox

## 2. Embedded Data Catalog

-   Design and implement dataset collection UI
-   Add column definition support
-   Create AI-readable interface
-   Create human-readable interface

## 3. Natural Language Query Engine

-   Build intent classification system
-   Implement entity extraction
  -   Table name recognition
  -   Column name recognition
  -   Example value recognition
-   Add session memory for context
-   Implement chat summary learning system

## 4. Retrieval & Indexing

-   Set up vector store
  -   Add table description embeddings
  -   Add column description embeddings
  -   Add lineage doc embeddings
  -   Add ETL code comment embeddings
-   Implement schema inverter
  -   Create tokenization system
  -   Add context window support

## 5. Query Execution Sandbox

-   Implement security features
  -   Read-only roles
  -   Query limits
  -   Query timeouts
-   Add result handling
  -   Sample row display
  -   Aggregation support

## 6. UI & Interaction Layer

-   Build chat interface
  -   Add text input area
  -   Implement table/column autocomplete
-   Create results panel
  -   Add metadata preview links
  -   Add embedded query results display

## 7. Feedback & Learning System

-   Implement correction capture
  -   Add wrong result flagging
  -   Add intent refinement support
-   Create adaptive prompt system
  -   Add usage logging
  -   Implement entity mapping fine-tuning
  -   Add query template adaptation

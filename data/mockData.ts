export interface Dataset {
    id: string;
    name: string;
    database: string;
    description: string;
    owner: string;
    lastUpdated: string;
    rowCount: number;
    columns: Column[];
    // GitHub/dbt integration fields
    source?: 'database' | 'dbt_model' | 'manual';
    githubInfo?: {
      repo: string;
      path: string;
      branch: string;
      sha: string;
      url: string;
    };
    dbtInfo?: {
      materializations: string;
      tags: string[];
      dependencies: string[];
      rawSql?: string;
    };
  }
  
  export interface Column {
    id: string;
    name: string;
    type: string;
    description: string;
    businessDefinition: string;
    isPrimaryKey: boolean;
    isNullable: boolean;
    dataQuality: number;
    lineage: LineageNode[];
  }

  // New interface for dbt models
  export interface DbtModel {
    id: string;
    name: string;
    fileName: string;
    description: string;
    path: string;
    sha: string;
    materializations: string;
    tags: string[];
    dependencies: string[];
    columns: Array<{ name: string; description: string; type?: string }>;
    rawSql: string;
    lastUpdated: string;
    repository: string;
    branch: string;
  }

  // New interface for dbt sources
  export interface DbtSource {
    id: string;
    name: string;
    schema: string;
    description: string;
    fileName: string;
    path: string;
    sha: string;
    tables: Array<{
      name: string;
      description: string;
      columns: Array<{
        name: string;
        description: string;
        type: string;
        tests: string[];
      }>;
      tags: string[];
    }>;
    rawYaml: string;
    lastUpdated: string;
    repository: string;
    branch: string;
  }

  // New interface for GitHub repository configuration
  export interface GitHubConfig {
    owner: string;
    repo: string;
    branch: string;
    token: string;
    modelsPath: string;
    isConnected: boolean;
    lastSync?: string;
  }
  
  export interface LineageNode {
    id: string;
    name: string;
    type: 'source' | 'transformation' | 'destination';
    database: string;
    table: string;
    column?: string;
  }
  
  export const mockDatasets: Dataset[] = [
    {
      id: "1",
      name: "customers",
      database: "production",
      description: "Customer master data containing all customer information",
      owner: "Data Team",
      lastUpdated: "2025-01-15",
      rowCount: 125000,
      columns: [
        {
          id: "c1",
          name: "customer_id",
          type: "INTEGER",
          description: "Unique identifier for customers",
          businessDefinition: "System-generated unique identifier assigned to each customer upon registration. Used as primary key across all customer-related tables.",
          isPrimaryKey: true,
          isNullable: false,
          dataQuality: 100,
          lineage: [
            { id: "l1", name: "user_registration", type: "source", database: "app_db", table: "users" },
            { id: "l2", name: "customer_etl", type: "transformation", database: "staging", table: "customer_staging" },
            { id: "l3", name: "customers", type: "destination", database: "production", table: "customers", column: "customer_id" }
          ]
        },
        {
          id: "c2",
          name: "email",
          type: "VARCHAR(255)",
          description: "Customer email address",
          businessDefinition: "Primary email address used for customer communication and login. Must be unique across the system and follow standard email format validation.",
          isPrimaryKey: false,
          isNullable: false,
          dataQuality: 98,
          lineage: [
            { id: "l4", name: "user_registration", type: "source", database: "app_db", table: "users" },
            { id: "l5", name: "email_validation", type: "transformation", database: "staging", table: "email_clean" },
            { id: "l6", name: "customers", type: "destination", database: "production", table: "customers", column: "email" }
          ]
        },
        {
          id: "c3",
          name: "first_name",
          type: "VARCHAR(100)",
          description: "Customer first name",
          businessDefinition: "Legal first name of the customer as provided during registration or profile update. Used for personalization and legal documentation.",
          isPrimaryKey: false,
          isNullable: true,
          dataQuality: 95,
          lineage: [
            { id: "l7", name: "user_registration", type: "source", database: "app_db", table: "users" },
            { id: "l8", name: "name_standardization", type: "transformation", database: "staging", table: "name_clean" },
            { id: "l9", name: "customers", type: "destination", database: "production", table: "customers", column: "first_name" }
          ]
        }
      ]
    },
    {
      id: "2",
      name: "orders",
      database: "production",
      description: "Transaction records for all customer orders",
      owner: "Analytics Team",
      lastUpdated: "2025-01-18",
      rowCount: 450000,
      columns: [
        {
          id: "o1",
          name: "order_id",
          type: "INTEGER",
          description: "Unique order identifier",
          businessDefinition: "System-generated unique identifier for each order transaction. Sequential numbering starting from order placement.",
          isPrimaryKey: true,
          isNullable: false,
          dataQuality: 100,
          lineage: [
            { id: "lo1", name: "checkout_system", type: "source", database: "app_db", table: "transactions" },
            { id: "lo2", name: "orders", type: "destination", database: "production", table: "orders", column: "order_id" }
          ]
        },
        {
          id: "o2",
          name: "customer_id",
          type: "INTEGER",
          description: "Reference to customer",
          businessDefinition: "Foreign key linking orders to customers. Establishes the relationship between purchase transactions and customer accounts.",
          isPrimaryKey: false,
          isNullable: false,
          dataQuality: 99,
          lineage: [
            { id: "lo3", name: "checkout_system", type: "source", database: "app_db", table: "transactions" },
            { id: "lo4", name: "customer_lookup", type: "transformation", database: "staging", table: "order_customer_mapping" },
            { id: "lo5", name: "orders", type: "destination", database: "production", table: "orders", column: "customer_id" }
          ]
        }
      ]
    },
    {
      id: "3",
      name: "product_analytics",
      database: "analytics",
      description: "Aggregated product performance metrics",
      owner: "Product Team",
      lastUpdated: "2025-01-18",
      rowCount: 50000,
      columns: [
        {
          id: "p1",
          name: "product_id",
          type: "INTEGER",
          description: "Product identifier",
          businessDefinition: "Unique identifier for products in the catalog. Links to product master data and enables tracking across all systems.",
          isPrimaryKey: true,
          isNullable: false,
          dataQuality: 100,
          lineage: [
            { id: "lp1", name: "product_catalog", type: "source", database: "app_db", table: "products" },
            { id: "lp2", name: "product_analytics", type: "destination", database: "analytics", table: "product_analytics", column: "product_id" }
          ]
        }
      ]
    }
  ];
  
  export const chatMessages = [
    {
      id: "1",
      type: "user" as const,
      content: "What is the customer_id column used for?"
    },
    {
      id: "2",
      type: "assistant" as const,
      content: "The customer_id column is a unique identifier for customers. It's the primary key in the customers table and serves as a system-generated unique identifier assigned to each customer upon registration. It's used as the primary key across all customer-related tables to establish relationships between customer data."
    }
  ];
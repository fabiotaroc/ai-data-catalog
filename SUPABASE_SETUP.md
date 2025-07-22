# Supabase Database Setup Guide

This guide will help you set up Supabase as the database for your AI Data Catalog application.

## Prerequisites

- A Supabase account (free tier is sufficient)
- Your AI Data Catalog project cloned locally

## Step 1: Create Supabase Project

1. Go to [supabase.com](https://supabase.com) and sign in/sign up
2. Click **"New Project"**
3. Choose your organization
4. Fill in project details:
   - **Name**: `ai-data-catalog` (or your preferred name)
   - **Database Password**: Generate a strong password (save this!)
   - **Region**: Choose closest to your users
5. Click **"Create new project"**
6. Wait for the project to be created (takes 1-2 minutes)

## Step 2: Get Your Credentials

1. In your Supabase dashboard, go to **Settings** → **API**
2. Copy the following values:
   - **Project URL** (starts with `https://`)
   - **Anon/Public Key** (starts with `eyJ`)
   - **Service Role Key** (starts with `eyJ` - keep this secret!)

## Step 3: Update Environment Variables

1. In your project root, update `.env.local`:

```bash
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

## Step 4: Run Database Schema

1. In Supabase dashboard, go to **SQL Editor**
2. Click **"New Query"**
3. Copy the entire contents of `database/schema.sql` from your project
4. Paste it into the SQL editor
5. Click **"Run"** to execute the schema

This will create:
- `users` table (for Clerk user data)
- `user_repositories` table (for GitHub repo connections)
- `dbt_models` table (for parsed dbt models)
- Proper indexes and Row Level Security policies

## Step 5: Verify Setup

1. Go to **Table Editor** in Supabase
2. You should see three new tables:
   - `users`
   - `user_repositories` 
   - `dbt_models`

## Step 6: Test the Integration

1. Start your Next.js app: `npm run dev`
2. Sign in with Clerk authentication
3. Go to Settings and connect a GitHub repository
4. Sync some dbt models
5. Check the **Table Editor** in Supabase to see your data

## Security Features

The setup includes:

- **Row Level Security (RLS)**: Users can only access their own data
- **Clerk Integration**: User authentication handled by Clerk
- **Secure API**: Service role key only used on server-side
- **Data Isolation**: Complete separation between users

## Troubleshooting

### "Failed to store dbt models"
- Check your `SUPABASE_SERVICE_ROLE_KEY` is correct
- Verify the schema was created successfully
- Check Supabase logs in the dashboard

### "Authentication required"
- Make sure you're signed in with Clerk
- Check your Clerk configuration is working

### RLS Policy Errors
- Ensure the RLS policies were created properly
- Check that the `auth.jwt()` function is available

## Database Schema Overview

```
users
├── id (UUID, Primary Key)
├── clerk_id (TEXT, Unique) 
├── email (TEXT)
├── name (TEXT)
└── timestamps

user_repositories  
├── id (UUID, Primary Key)
├── user_id (UUID, Foreign Key)
├── owner (TEXT)
├── repo (TEXT) 
├── branch (TEXT)
├── models_path (TEXT)
├── last_sync (TIMESTAMP)
└── timestamps

dbt_models
├── id (UUID, Primary Key)
├── user_id (UUID, Foreign Key)
├── repository_id (UUID, Foreign Key) 
├── model_id (TEXT)
├── name (TEXT)
├── file_name (TEXT)
├── description (TEXT)
├── path (TEXT)
├── sha (TEXT)
├── materializations (TEXT)
├── tags (JSONB)
├── dependencies (JSONB) 
├── columns (JSONB)
├── raw_sql (TEXT)
├── repository (TEXT)
├── branch (TEXT)
└── timestamps
```

## Next Steps

Once setup is complete:

1. Your dbt models will persist between sessions
2. Each user has isolated data
3. You can connect multiple GitHub repositories
4. The lineage view will show your actual model dependencies
5. All data is automatically backed up by Supabase 
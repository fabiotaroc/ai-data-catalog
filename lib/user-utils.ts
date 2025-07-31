import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

/**
 * Ensures a user record exists in the database for the given Clerk user ID.
 * Creates one if it doesn't exist.
 * Returns the user's UUID from the database.
 */
export async function ensureUserExists(
  clerkId: string, 
  email?: string, 
  name?: string
): Promise<string | null> {
  try {
    // First, try to find existing user
    const { data: existingUser, error: findError } = await supabase
      .from('users')
      .select('id')
      .eq('clerk_id', clerkId)
      .single();

    if (!findError && existingUser) {
      return existingUser.id;
    }

    // If user doesn't exist, create them
    const { data: newUser, error: createError } = await supabase
      .from('users')
      .insert({
        clerk_id: clerkId,
        email: email || null,
        name: name || null,
      })
      .select('id')
      .single();

    if (createError) {
      console.error('Error creating user:', createError);
      return null;
    }

    return newUser.id;
  } catch (error) {
    console.error('Error in ensureUserExists:', error);
    return null;
  }
}

/**
 * Gets the user's UUID from their Clerk ID, creating the user record if needed.
 */
export async function getUserId(clerkId: string): Promise<string | null> {
  try {
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('id')
      .eq('clerk_id', clerkId)
      .single();

    if (userError) {
      // If user not found, create them
      if (userError.code === 'PGRST116') {
        return await ensureUserExists(clerkId);
      }
      console.error('Error fetching user:', userError);
      return null;
    }

    return userData.id;
  } catch (error) {
    console.error('Error in getUserId:', error);
    return null;
  }
}
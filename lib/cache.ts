import { cache } from 'react';

// Cache configuration
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes in milliseconds
const CACHE_VERSION = '1.0';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  version: string;
}

// Storage utility for sessionStorage
class CacheStorage {
  private static isClient = typeof window !== 'undefined';

  static get<T>(key: string): T | null {
    if (!this.isClient) return null;
    
    try {
      const item = sessionStorage.getItem(key);
      if (!item) return null;
      
      const cacheEntry: CacheEntry<T> = JSON.parse(item);
      
      // Check if cache is expired or version mismatch
      const isExpired = Date.now() - cacheEntry.timestamp > CACHE_DURATION;
      const isVersionMismatch = cacheEntry.version !== CACHE_VERSION;
      
      if (isExpired || isVersionMismatch) {
        this.remove(key);
        return null;
      }
      
      return cacheEntry.data;
    } catch {
      return null;
    }
  }

  static set<T>(key: string, data: T): void {
    if (!this.isClient) return;
    
    try {
      const cacheEntry: CacheEntry<T> = {
        data,
        timestamp: Date.now(),
        version: CACHE_VERSION
      };
      sessionStorage.setItem(key, JSON.stringify(cacheEntry));
    } catch {
      // Handle storage quota exceeded or other errors silently
    }
  }

  static remove(key: string): void {
    if (!this.isClient) return;
    sessionStorage.removeItem(key);
  }

  static clear(): void {
    if (!this.isClient) return;
    sessionStorage.clear();
  }

  static has(key: string): boolean {
    return this.get(key) !== null;
  }
}

// Enhanced fetch function with caching
async function cachedFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const cacheKey = `cache_${url}_${JSON.stringify(options)}`;
  
  // Try to get from sessionStorage first
  const cachedData = CacheStorage.get<T>(cacheKey);
  if (cachedData !== null) {
    console.log(`Cache HIT for ${url}`);
    return cachedData;
  }
  
  console.log(`Cache MISS for ${url}, fetching from API`);
  
  // Fetch with appropriate cache headers for browser cache
  const enhancedOptions: RequestInit = {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    // Use default browser caching but allow revalidation
    cache: 'default'
  };

  const response = await fetch(url, enhancedOptions);
  
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  
  const data = await response.json();
  
  // Store in sessionStorage
  CacheStorage.set(cacheKey, data);
  
  return data;
}

// React cache for request deduplication within the same render cycle
export const getCachedDatabaseConnections = cache(async () => {
  return cachedFetch<{ connections: any[] }>('/api/database-connections');
});

export const getCachedModelsSync = cache(async () => {
  return cachedFetch<{ models: any[]; sources: any[] }>('/api/models/sync');
});

export const getCachedColumnMetadata = cache(async () => {
  return cachedFetch<{ tables: { all: any[]; dbtTables: any[]; sourceTables: any[] }; stats: any }>('/api/column-metadata');
});

export const getCachedUnifiedModels = cache(async () => {
  return cachedFetch<{ models: any[]; stats: any; lastUpdated: string }>('/api/unified-models');
});

// Cache invalidation utilities
export const invalidateCache = {
  // Invalidate all caches
  all: () => {
    CacheStorage.clear();
  },
  
  // Invalidate specific cache types
  databaseConnections: () => {
    CacheStorage.remove('cache_/api/database-connections_{}');
  },
  
  models: () => {
    CacheStorage.remove('cache_/api/models/sync_{}');
  },
  
  columnMetadata: () => {
    CacheStorage.remove('cache_/api/column-metadata_{}');
  },
  
  unifiedModels: () => {
    CacheStorage.remove('cache_/api/unified-models_{}');
  },
  
  // Invalidate after mutations
  afterConnectionCreate: () => {
    invalidateCache.databaseConnections();
  },
  
  afterConnectionUpdate: () => {
    invalidateCache.databaseConnections();
  },
  
  afterConnectionDelete: () => {
    invalidateCache.databaseConnections();
  },
  
  afterMetadataSync: () => {
    invalidateCache.columnMetadata();
    invalidateCache.unifiedModels(); // Database metadata affects unified models
    invalidateCache.databaseConnections(); // Update last_sync timestamps
  },
  
  afterModelsSync: () => {
    invalidateCache.models();
    invalidateCache.unifiedModels(); // dbt models affect unified models
    invalidateCache.columnMetadata(); // Models may affect column metadata
  }
};

// Hook for getting cache status
export const useCacheStatus = () => {
  const hasConnectionsCache = CacheStorage.has('cache_/api/database-connections_{}');
  const hasModelsCache = CacheStorage.has('cache_/api/models/sync_{}');
  const hasColumnMetadataCache = CacheStorage.has('cache_/api/column-metadata_{}');
  const hasUnifiedModelsCache = CacheStorage.has('cache_/api/unified-models_{}');
  
  return {
    hasConnectionsCache,
    hasModelsCache,
    hasColumnMetadataCache,
    hasUnifiedModelsCache,
    hasAnyCache: hasConnectionsCache || hasModelsCache || hasColumnMetadataCache || hasUnifiedModelsCache
  };
};

// Utility to preload data (useful for prefetching)
export const preloadData = {
  databaseConnections: () => getCachedDatabaseConnections(),
  models: () => getCachedModelsSync(),
  columnMetadata: () => getCachedColumnMetadata(),
  unifiedModels: () => getCachedUnifiedModels(),
  
  // Preload all critical data
  all: async () => {
    await Promise.allSettled([
      preloadData.databaseConnections(),
      preloadData.models(),
      preloadData.columnMetadata(),
      preloadData.unifiedModels()
    ]);
  }
};

export { CacheStorage }; 
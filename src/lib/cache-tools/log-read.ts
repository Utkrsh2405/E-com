import { getSetting } from "@/lib/settings/store";
import { CACHE_LOG_KEY, parseCacheLog, type CacheLogEntry } from "./log";

export const readCacheLog = (): Promise<CacheLogEntry[]> => getSetting(CACHE_LOG_KEY, (v) => parseCacheLog(v), []);

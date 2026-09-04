export interface LogEntry {
  level: "info" | "warn" | "error";
  message: string;
  scope?: string;
  data?: any;
  timestamp: string;
}

const errorBuffer: LogEntry[] = [];
const MAX_ERROR_BUFFER = 100;

export const logger = {
  info: (message: string, data?: any, scope?: string) => {
    const time = new Date().toISOString();
    const prefix = scope ? `[INFO in ${scope}]` : `[INFO]`;
    console.log(`${prefix} ${time} - ${message}`, data !== undefined ? data : '');
  },

  warn: (message: string, data?: any, scope?: string) => {
    const time = new Date().toISOString();
    const prefix = scope ? `[WARN in ${scope}]` : `[WARN]`;
    console.warn(`${prefix} ${time} - ${message}`, data !== undefined ? data : '');
  },

  error: (message: string, error?: any, scope?: string) => {
    const time = new Date().toISOString();
    const prefix = scope ? `[ERROR in ${scope}]` : (message.startsWith("[ERROR in") ? "" : "[ERROR]");
    const formatted = prefix ? `${prefix} ${time} - ${message}` : `${time} - ${message}`;
    
    console.error(formatted, error !== undefined ? error : '');
    
    const entry: LogEntry = {
      level: "error",
      message,
      scope,
      data: error,
      timestamp: time
    };

    errorBuffer.push(entry);
    if (errorBuffer.length > MAX_ERROR_BUFFER) {
      errorBuffer.shift();
    }
  },

  getRecentErrors: (): LogEntry[] => {
    return [...errorBuffer];
  },

  clearErrors: () => {
    errorBuffer.length = 0;
  }
};

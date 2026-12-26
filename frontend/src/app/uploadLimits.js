const MAX_FILE_MB = 25;

export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
export const FILE_SIZE_LABEL = `${MAX_FILE_MB} MB`;
export const FILE_SIZE_ERROR = `Files must be ${FILE_SIZE_LABEL} or smaller.`;

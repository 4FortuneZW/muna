import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.LOG_DIR = mkdtempSync(join(tmpdir(), 'bot-test-log-'));

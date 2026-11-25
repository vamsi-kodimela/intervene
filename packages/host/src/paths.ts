import { homedir } from 'node:os';
import { join } from 'node:path';

export const HOST_NAME = 'com.intervene.host';
export const DEFAULT_PORT = 7411;
export const PORT_RANGE = 10; // 7411..7420: one per browser profile running Intervene
export const VERSION: string = typeof __VERSION__ === 'string' ? __VERSION__ : '0.0.0';

export const extensionId = (): string => process.env['INTERVENE_EXTENSION_ID'] || (typeof __EXTENSION_ID__ === 'string' ? __EXTENSION_ID__ : '');

export const home = (): string => process.env['INTERVENE_HOME'] || join(homedir(), '.intervene');
export const tokenPath = (): string => join(home(), 'token');
export const hostJsPath = (): string => join(home(), 'host.js');
export const wrapperPath = (): string => join(home(), process.platform === 'win32' ? 'host.cmd' : 'host.sh');
export const manifestPath = (): string => join(home(), `${HOST_NAME}.json`);
export const logPath = (): string => join(home(), 'host.log');

export const isWindows = process.platform === 'win32';

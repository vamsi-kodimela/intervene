import { install, registerCommand, status, uninstall } from './install.js';
import { home, VERSION } from './paths.js';

const [, , command = 'help', ...rest] = process.argv;

function out(line = ''): void {
  process.stdout.write(line + '\n');
}

async function main(): Promise<number> {
  switch (command) {
    case 'install': {
      const major = Number(process.versions.node.split('.')[0]);
      if (major < 22) {
        out(`Node ${process.versions.node} is too old; The Intervene's MCP host needs Node 22 or newer.`);
        return 1;
      }
      const r = install();
      out(`The Intervene host ${VERSION} installed to ${r.home}`);
      out(`  extension id : ${r.extensionId}`);
      out(`  manifest     : ${r.manifest}`);
      if (r.registered.length === 0) {
        out('  WARNING: no Chrome/Chromium/Edge installation found to register with.');
      } else {
        for (const x of r.registered) out(`  registered   : ${x}`);
      }
      out();
      out('Next: open chrome://extensions, make sure The Intervene is loaded and enabled, then click Reload on it.');
      out('The MCP server starts with the extension. Register it with your agent:');
      out();
      out(`  ${registerCommand()}`);
      out();
      out('The side panel → Settings shows the same command (the port may differ if 7411 was busy).');
      return 0;
    }
    case 'uninstall': {
      const removed = uninstall(rest.includes('--purge'));
      if (removed.length === 0) out('Nothing to remove.');
      for (const x of removed) out(`removed ${x}`);
      if (!rest.includes('--purge')) out(`Kept ${home()} (host, log). Use --purge to delete it too.`);
      return 0;
    }
    case 'status': {
      const s = await status();
      out(`installed : ${s.installed ? 'yes' : 'no'} (${s.manifest})`);
      if (s.endpoint) {
        out(`endpoint  : ${s.endpoint}`);
        out(`health    : ${JSON.stringify(s.health)}`);
      } else {
        out('endpoint  : not listening (is Chrome running with the extension enabled?)');
      }
      return 0;
    }
    case 'register-command': {
      out(registerCommand());
      return 0;
    }
    case 'version':
    case '--version':
    case '-v':
      out(VERSION);
      return 0;
    default:
      out(`the-intervene ${VERSION} — MCP host for The Intervene Chrome extension

  the-intervene install             register the native-messaging host for Chrome/Chromium/Edge (current user)
  the-intervene uninstall [--purge] remove the registration (and ~/.intervene with --purge)
  the-intervene status              is the host installed and is the MCP endpoint up?
  the-intervene register-command    print the "claude mcp add" command

Environment: INTERVENE_HOME (default ~/.intervene), INTERVENE_PORT (fixed port; default scans 7411-7420).`);
      return command === 'help' ? 0 : 1;
  }
}

main().then(
  (code) => process.exit(code),
  (err) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  },
);

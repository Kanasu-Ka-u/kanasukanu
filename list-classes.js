const fs = require('fs');
const files = fs.readdirSync('.').filter(f => f.endsWith('.html')).concat(fs.readdirSync('workbooks').filter(f => f.endsWith('.html')).map(f => 'workbooks/' + f));
const classes = new Set();
for (const f of files) {
  const html = fs.readFileSync(f, 'utf8');
  for (const m of html.matchAll(/class="([^"]+)"/g)) m[1].split(/\s+/).forEach(c => c && classes.add(c));
}
console.log([...classes].sort().join('\n'));

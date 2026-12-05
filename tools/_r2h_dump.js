const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync('src/forms.js', 'utf8');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(src + '\nthis.FORMS=FORMS;', sandbox);
const ids = process.argv.slice(2);
const out = [];
for (const id of ids) {
  const f = sandbox.FORMS[id];
  out.push('==== ' + id + ' | ' + f.t);
  f.s.forEach((sec, si) => {
    out.push('-- SEC ' + (si+1) + ' | ' + JSON.stringify(sec[0]) + ' | help ' + JSON.stringify(sec[1]));
    (sec[2] || []).forEach((field, fi) => {
      const [label, type, opt, flags, key, showIf] = field;
      let optS = '';
      if (opt && typeof opt === 'object' && !Array.isArray(opt)) {
        optS = 'cols=' + (opt.c||'') + ' | rows=' + (opt.rl||'') + ' | r=' + (opt.r||'');
      } else if (opt) optS = String(opt);
      out.push([fi+1, type, flags||'', key||'', showIf||'', label, optS].join('\t'));
    });
  });
}
fs.writeFileSync('docs/_src-text/portal-dump.txt', out.join('\n'), 'utf8');
console.log('fields dumped', out.length);

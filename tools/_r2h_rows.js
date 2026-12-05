const fs = require('fs');
const vm = require('vm');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('src/forms.js','utf8') + '\nthis.FORMS=FORMS; this.LEGAL=LEGAL; this.TRL_FB=TRL_FB;', sandbox);
const norm = s => String(s||'').replace(/\u200c/g,'').replace(/[ـ]/g,'').replace(/\s+/g,' ').trim();
const srcOf = {
  fo_epc:'docs/_src-text/fo_epc.txt', fo_prod:'docs/_src-text/fo_prod.txt', fo_inv:'docs/_src-text/fo_inv.txt',
  fo0:'docs/_src-text/fo_epc.txt', fo1:'docs/_src-text/fo_legacy.txt',
  fb1:'docs/_src-text/fb1.txt', fb2:'docs/_src-text/fb2.txt', fb3:'docs/_src-text/fb3.txt',
  fbt1:'docs/_src-text/fb1.txt', fbt3:'docs/_src-text/fbt3.txt', fbt2:'docs/_src-text/fb2.txt', fbt4:'docs/_src-text/fbt4.txt',
  fbeval:'docs/FIRST-BATCH-SPEC.md', fbcoop:'docs/FIRST-BATCH-SPEC.md',
  tx3:'docs/_src-text/taxzip-پرسشنامه_پروژه_های_تحقیق_وتوسعه_Rev2_1_.docx.txt',
  tcq:'docs/_src-text/tcq-xlsx.txt',
  inv:'docs/_src-text/inv.txt', pinfo:'docs/_src-text/pinfo.txt',
  nd1:'docs/_src-text/s12.txt', xneed:'docs/_src-text/s12.txt', call:'docs/_src-text/call-flow.txt',
  tx5:'docs/_src-text/tax-forms.txt', tx7:'docs/_src-text/tax-forms.txt', tx8:'docs/_src-text/tax-forms.txt'
};
const ids = Object.keys(srcOf);
let md = [];
let missing = [];
for (const id of ids) {
  const src = norm(fs.readFileSync(srcOf[id],'utf8'));
  const f = sandbox.FORMS[id];
  md.push('\n### `'+id+'` — '+f.t+'\n');
  md.push('Source file: `'+srcOf[id].replace('docs/_src-text/','docs/_src-text/')+'`\n');
  md.push('| # | source quote (if found) | portal label | type | status |');
  md.push('|---|---|---|---|---|');
  let n = 0;
  f.s.forEach(sec => {
    n++;
    const head = sec[0] || '(no section title)';
    const inSrc = head && src.includes(norm(head).slice(0, Math.min(24, norm(head).length)));
    md.push(`| S${n} | ${inSrc ? esc(head) : '—'} | section: ${esc(head)} | — | ${inSrc ? 'same' : 'see-notes'} |`);
    if (sec[1]) {
      n++;
      const h = norm(sec[1]);
      const hit = src.includes(h.slice(0, Math.min(30, h.length)));
      md.push(`| H | ${hit ? esc(sec[1]) : '—'} | help: ${esc(sec[1])} | help | ${hit ? 'same' : 'see-notes'} |`);
      if (!hit) missing.push(id+' HELP '+sec[1].slice(0,80));
    }
    (sec[2]||[]).forEach(field => {
      const [label, type, opt, flags] = field;
      const lab = norm(label);
      const slice = lab.slice(0, Math.min(28, lab.length));
      const hit = slice.length > 8 && src.includes(slice);
      let optS = '';
      if (opt && typeof opt === 'object') optS = ' cols: '+(opt.c||'')+(opt.rl?(' / rows: '+opt.rl):'');
      else if (opt) optS = ' options: '+opt;
      const req = flags && flags.includes('*') ? ' required' : '';
      const st = hit ? 'same' : 'see-notes';
      if (!hit) missing.push(id+' | '+label.slice(0,100));
      md.push(`| ${++n} | ${hit ? esc(label) : '—'} | ${esc(label)}${esc(optS)} | ${type}${req} | ${st} |`);
    });
  });
}
function esc(s){return String(s||'').replace(/\|/g,'/').replace(/\n/g,' ');}
fs.writeFileSync('docs/_src-text/rows.md', md.join('\n'), 'utf8');
fs.writeFileSync('docs/_src-text/not-in-src.txt', missing.join('\n'), 'utf8');
console.log('rows', md.length, 'unmatched', missing.length);

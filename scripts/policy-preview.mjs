import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');

const style = `
  .policy-preview-note{margin:1rem 0 0;color:var(--taupe);font-size:.9rem}
  .policy-hub .policy-jumps{width:100%;padding-top:0}
  .policy-disclosure .policy-summary{display:block;margin-top:.45rem;font:400 .98rem/1.5 var(--sans);letter-spacing:normal}
  .policy-body>*{max-width:73ch}
  .policy-body h3{margin:1.5rem 0 .45rem;font-size:1.4rem}
  .policy-body p{margin:0 0 .95rem}
  .policy-version{font-size:.9rem}
`;

const script = `
  (() => {
    function openPolicy(fragment) {
      if (!fragment) return;
      const target = document.getElementById(fragment.slice(1));
      const disclosure = target?.closest('.policy-disclosure');
      if (!disclosure) return;
      disclosure.open = true;
      return target;
    }
    function followPolicyLink() {
      openPolicy(location.hash)?.scrollIntoView({block:'start'});
    }
    document.addEventListener('click', event => {
      const link = event.target.closest('a[href^="#"]');
      if (link) openPolicy(link.hash);
    });
    window.addEventListener('hashchange', followPolicyLink);
    followPolicyLink();
  })();
`;

function renderBlock(block,policy,policies){
  if(block.heading){
    const id = block.id ? ' id="'+escape(block.id)+'"' : '';
    return '<h3'+id+'>'+escape(block.heading)+'</h3>';
  }
  if(block.href){
    return '<p><a href="'+escape(block.href)+'">'+escape(block.text)+'</a></p>';
  }
  let text = escape(block.text).replaceAll('\v','<br>');
  for(const related of policies){
    if(related.id===policy.id)continue;
    const label = escape(related.title);
    text = text.replaceAll(label,'<a href="#'+escape(related.id)+'">'+label+'</a>');
  }
  return '<p>'+text+'</p>';
}

function renderPolicies(policies,preview){
  const links = policies.map(({id,label})=>'<a href="#'+escape(id)+'">'+escape(label)+'</a>').join('');
  const panels = policies.map(policy=>`
    <details class="programme-disclosure policy-disclosure" id="${escape(policy.id)}">
      <summary><h2>${escape(policy.title)}<span class="policy-summary">${escape(policy.summary)}</span></h2></summary>
      <div class="programme-details policy-body">
        <p class="policy-version">${escape(preview ? policy.version : 'Policy version · 1 December 2026')}</p>
        ${policy.blocks.map(block=>renderBlock(block,policy,policies)).join('\n        ')}
      </div>
    </details>`).join('\n');
  return `<section class="page-hero"><div class="wrap">
    <a class="back-link" href="/">Back to Home</a>
    <h1>Resources &amp; Policies</h1>
    <p class="lead">Read the terms for tutoring and how Auxesis Education supports student welfare, academic integrity and privacy.</p>
    ${preview ? '<p class="policy-preview-note">Private preview · 1 December 2026 draft</p>' : ''}
  </div></section>
  <section class="section policy-hub" aria-label="Tutoring policies"><div class="wrap">
    <nav class="programme-nav policy-jumps" aria-label="Jump to a policy">${links}</nav>
    ${panels}
  </div></section><script>${script}</script>`;
}

export function applyPolicyPreview(root,publicFiles,{preview=true}={}){
  for(const file of publicFiles){
    const path = resolve(root,file);
    const html = readFileSync(path,'utf8');
    const updated = html.replace(/<footer\b[\s\S]*?<\/footer>/,footer=>
      footer.replace('<a href="/privacy-consent/">Privacy &amp; Consent</a>','')
        .replace('<a href="/enquire/">Enquire</a>',''));
    if(updated!==html)writeFileSync(path,updated);
  }
  applyRelatedCopy(root);
  const policies = JSON.parse(readFileSync('content/policy-preview.json','utf8'));
  const page = resolve(root,'tutoring-policies/index.html');
  const html = readFileSync(page,'utf8');
  const oldBody = /(<main id="main">)[\s\S]*?(?=<section class="cta-band">)/;
  if(!oldBody.test(html))throw Error('Expected the current Policies page body before its enquiry section');
  let updated = html
    .replace(oldBody,(_,start)=>start+renderPolicies(policies,preview))
    .replace(/<title>[^<]*<\/title>/,'<title>Resources &amp; Policies | Auxesis Education</title>')
    .replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="Read the terms for tutoring and the Auxesis Education policies on student safeguarding, academic integrity, technology and privacy.">')
    .replace('</head>','<style id="policy-preview-styles">'+style+'</style></head>');
  if(preview)updated=updated.replace(/<meta name="robots" content="[^"]*">/,'')
    .replace('</head>','<meta name="robots" content="noindex,nofollow"></head>');
  writeFileSync(page,updated);
}

function updatePage(root,file,edit){
  const path = resolve(root,file);
  const original = readFileSync(path,'utf8');
  const updated = edit(original);
  if(updated===original)throw Error('Expected policy-related changes on '+file);
  writeFileSync(path,updated);
}

function applyRelatedCopy(root){
  const attendance = 'For students under 18, a parent or guardian must join at least part of the Meet &amp; Greet.';
  const privacy = '/tutoring-policies/#privacy-consent';
  updatePage(root,'index.html',html=>html.replace(
    'This is usually my first conversation with the student; parents are welcome to take part.',
    'This is usually my first conversation with the student. '+attendance));
  updatePage(root,'how-tutoring-works/index.html',html=>html
    .replace('Parents are welcome to take part.',attendance)
    .replace('Cameras are expected to stay on during tutoring.',
      'Keep your camera on where possible. We can make reasonable exceptions.')
    .replace(/<p>Between sessions, students can contact me[\s\S]*?<\/p>/,
      '<p>Students can contact me about their learning by email or through agreed Google Chat. For students under 18, this is with parent or guardian permission. WhatsApp is optional, and any WhatsApp chat with a student under 18 must include a parent or guardian. I normally arrange scheduling through parents or guardians unless they separately agree that their child can arrange lessons directly.</p><p>I normally reply within 24 hours on business days, excluding Canadian statutory holidays. <a href="/tutoring-policies/#safeguarding">Read the Student Safeguarding &amp; Welfare Policy</a>.</p>'));
  updatePage(root,'enquire/index.html',html=>html
    .replace('Parents are welcome to take part; a separate parent phone call is not a required step.',
      attendance+' A separate parent phone call is optional.')
    .replace('href="/privacy-consent/"','href="'+privacy+'"'));
  updatePage(root,'faq/index.html',html=>html.replace(
    /<p>Regular tutoring is prepaid in agreed blocks\.[\s\S]*?<\/p>\s*<p><a[^>]*href="\/tutoring-policies\/"[^>]*>[\s\S]*?<\/a><\/p>/,
    '<p>Regular tutoring is prepaid in agreed blocks. Notice and replacement availability determine whether a missed lesson can be rescheduled or charged. If I can’t offer reasonable replacement times within four weeks of the original lesson, your prepaid credit carries forward.</p><p><a class="text-link" href="/tutoring-policies/#parent-terms">Parent Terms and Conditions</a> · <a class="text-link" href="/tutoring-policies/#cancellations">Cancellations and rescheduling</a></p>'));
  // A static redirect preserves old bookmarks and provides a link if automatic forwarding is disabled.
  updatePage(root,'privacy-consent/index.html',html=>html
    .replace(/<main id="main">[\s\S]*?<\/main>/,
      '<main id="main"><section class="page-hero"><div class="wrap"><h1>Privacy &amp; Consent</h1><p class="lead"><a href="'+privacy+'">Read the Privacy &amp; Consent policy</a>.</p></div></section></main>')
    .replace(/<meta name="robots" content="[^"]*">/,'')
    .replace('rel="canonical" href="https://auxedu.com/privacy-consent/"','rel="canonical" href="https://auxedu.com/tutoring-policies/"')
    .replace('</head>','<meta name="robots" content="noindex,nofollow"><meta http-equiv="refresh" content="0;url='+privacy+'"></head>'));
}

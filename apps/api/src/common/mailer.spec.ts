import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { emailLayout, emailText } from './mailer.service';

describe('vzhled e-mailů', () => {
  const html = emailLayout('<p>Obnova hesla</p>', 'https://www.dejinzerat.cz');
  it('má nahoře logo DEJINZERAT.CZ jako PNG z webu', () => {
    assert.match(html, /<img src="https:\/\/www\.dejinzerat\.cz\/email\/logo\.png"[^>]*alt="DEJINZERAT\.CZ"/);
    assert.ok(html.indexOf('logo.png') < html.indexOf('Obnova hesla'));
  });
  it('obsah zůstane beze změny a patička ukazuje adresu webu', () => {
    assert.ok(html.includes('<p>Obnova hesla</p>'));
    assert.match(html, />www\.dejinzerat\.cz<\/a>/);
  });
});

describe('textová verze e-mailů', () => {
  const o = 'https://www.dejinzerat.cz';
  it('nezačíná adresou z loga a odkaz s popiskem přepíše na „popisek: adresa“', () => {
    const t = emailText('<p>Dobrý den,</p><p><a href="https://x.cz/a?token=1" style="color:#fff">Nastavit nové heslo</a></p>', o);
    assert.ok(t.startsWith('Dobrý den,'));
    assert.ok(t.includes('Nastavit nové heslo: https://x.cz/a?token=1'));
    assert.ok(!t.includes('<'));
  });
  it('holý odkaz nechá jednou, převede entity, seznamy a zalomení', () => {
    const t = emailText('<p>A &amp; B&nbsp;&quot;C&quot; &#39;D&#39;<br>řádek</p><ul><li>jedna</li><li>dvě</li></ul><p><a href="https://x.cz">https://x.cz</a></p>', o);
    assert.ok(t.includes(`A & B "C" 'D'\nřádek`));
    assert.ok(t.includes('- jedna\n- dvě'));
    assert.equal(t.split('https://x.cz').length, 2);
  });
  it('vynechá styly a končí patičkou s adresou webu', () => {
    const t = emailText('<style>p{color:red}</style><p>Ahoj</p>', o);
    assert.ok(!t.includes('color'));
    assert.match(t, /\n--\nDEJINZERAT\.cz · www\.dejinzerat\.cz · inzertní portál\n$/);
  });
});

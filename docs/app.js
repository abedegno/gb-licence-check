import { check, generate } from './licence.js';
const form = document.querySelector('form');
const output = document.querySelector('output');
const el = (id) => document.getElementById(id);
const value = (id) => el(id).value;
const fields = document.querySelector('fieldset');
const number = document.querySelector('#number');
function clearResult() { output.textContent = ''; }
form.oninput = clearResult;
form.onreset = clearResult;
window.addEventListener('pagehide', () => form.reset());
function mode(make) {
    form.reset();
    fields.hidden = fields.disabled = !make;
    el('lookupFields').hidden = number.disabled = make;
    el('make').setAttribute('aria-pressed', String(make));
    el('lookup').setAttribute('aria-pressed', String(!make));
    el('submit').textContent = make ? 'Generate candidate →' : 'Check letters →';
}
el('make').onclick = () => mode(true);
el('lookup').onclick = () => mode(false);
form.onsubmit = e => {
    e.preventDefault();
    try {
        if (fields.disabled) {
            const result = check(number.value);
            output.textContent = (result.matches ? 'Checksum matches the model.' : 'Checksum mismatch.') +
                (result.discriminator === '9' ? '' : ' This discriminator is unverified.');
        }
        else {
            const candidate = generate({ surname: value('surname'), initials: value('initials'),
                birthDate: value('birth'), monthOffset: value('offset') === '50' ? 50 : 0,
                discriminator: value('digit') });
            output.textContent = candidate + (value('digit') === '9' ? ' · Candidate' : ' · Unverified discriminator');
        }
    }
    catch (error) {
        output.textContent = error instanceof Error ? error.message : 'Check your entry.';
    }
};

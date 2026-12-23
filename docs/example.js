import { generate, check } from './licence.js';
const candidate = generate({
    surname: 'Example', initials: 'QZ', birthDate: '2000-02-29', monthOffset: 0
});
console.log(candidate, check(candidate));

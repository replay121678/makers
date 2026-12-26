// 멈춘 화면(시상식, 사람, 목록)의 이름에도 같은 빛이 닿습니다.
import { lamp } from './beam.js';
const nodes = () => document.querySelectorAll('.sheet h1,.sheet .who.big .name b'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
await document.fonts.ready;
const light = lamp({ still }), aim = () => light.aim(nodes(), { count: Number(document.querySelector('.sheet').dataset.works) || 40 });
aim(); light.on(true);
addEventListener('resize', aim);

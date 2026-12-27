import { isStale } from './ko.js';

const notice = document.querySelector('.stale');
notice.hidden = !isStale(notice.dataset.week);

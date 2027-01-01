// 시험끼리 공유 그림을 나눠 씁니다. 그림 이름은 내용의 해시라서 내용이 바뀌면 새로 그립니다.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
export const cards = join(tmpdir(), 'borrow-test-cards');

import type { Entry } from './tournament';

/**
 * Online leaderboard (Firebase Cloud Firestore, collection "scores").
 * The Firebase SDK is loaded lazily, only when the leaderboard is used, so the
 * game itself still starts instantly. These config values are public by design;
 * the Firestore security rules are what protect the data.
 */
const firebaseConfig = {
  apiKey: 'AIzaSyBhRA5KPq9UuhgAdiNT1PNT_9zOamMqYFQ',
  authDomain: 'deadon-e523e.firebaseapp.com',
  projectId: 'deadon-e523e',
  storageBucket: 'deadon-e523e.firebasestorage.app',
  messagingSenderId: '833957205706',
  appId: '1:833957205706:web:eae14408b106f86e1e8633',
};

const COLLECTION = 'scores';
const PENDING_KEY = 'deadon.pending.v1';
const TIMEOUT_MS = 8000;

type FS = typeof import('firebase/firestore/lite');
let ready: Promise<{ fs: FS; db: import('firebase/firestore/lite').Firestore }> | null = null;

function load() {
  if (!ready) {
    ready = (async () => {
      const [{ initializeApp }, fs] = await Promise.all([import('firebase/app'), import('firebase/firestore/lite')]);
      const app = initializeApp(firebaseConfig);
      return { fs, db: fs.getFirestore(app) };
    })();
    ready.catch(() => (ready = null)); // allow a retry later
  }
  return ready;
}

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), TIMEOUT_MS))]);
}

/** Top N scores worldwide. Throws if unreachable. */
export async function fetchWorld(n = 10): Promise<Entry[]> {
  const { fs, db } = await withTimeout(load());
  const q = fs.query(fs.collection(db, COLLECTION), fs.orderBy('score', 'desc'), fs.limit(n));
  const snap = await withTimeout(fs.getDocs(q));
  return snap.docs.map((d) => {
    const x = d.data();
    const at = x.at && typeof x.at.toMillis === 'function' ? x.at.toMillis() : 0;
    return { name: String(x.name), score: Number(x.score), level: Number(x.level), stage: Number(x.stage), deadOns: Number(x.deadOns), at };
  });
}

/** 1-based world rank for a score (how many beat it + 1). */
export async function worldRank(score: number): Promise<number> {
  const { fs, db } = await withTimeout(load());
  const q = fs.query(fs.collection(db, COLLECTION), fs.where('score', '>', score));
  const snap = await withTimeout(fs.getCount(q));
  return snap.data().count + 1;
}

async function send(e: Entry) {
  const { fs, db } = await withTimeout(load());
  await withTimeout(
    fs.addDoc(fs.collection(db, COLLECTION), {
      name: e.name,
      score: Math.round(e.score),
      level: e.level,
      stage: e.stage,
      deadOns: e.deadOns,
      at: fs.serverTimestamp(),
    }),
  );
}

function pending(): Entry[] {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]') as Entry[];
  } catch {
    return [];
  }
}
function setPending(list: Entry[]) {
  try {
    if (list.length) localStorage.setItem(PENDING_KEY, JSON.stringify(list));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    /* ignore */
  }
}

/** Submit a score; if offline it is queued and retried next time. */
export async function submitScore(e: Entry): Promise<boolean> {
  try {
    await send(e);
    return true;
  } catch (err) {
    console.warn('score submit failed, queued', err);
    setPending([...pending(), e]);
    return false;
  }
}

/** Retry any scores that failed to upload earlier. */
export async function flushPending(): Promise<void> {
  const list = pending();
  if (!list.length) return;
  const left: Entry[] = [];
  for (const e of list) {
    try {
      await send(e);
    } catch {
      left.push(e);
    }
  }
  setPending(left);
}

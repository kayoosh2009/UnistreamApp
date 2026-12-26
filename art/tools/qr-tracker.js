import {
  auth,
  db,
  onAuthStateChanged,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  increment,
  serverTimestamp
} from "../../firebase.js";

const COLLECTION = "qr_tracks";

function getCurrentUser() {
  return new Promise((resolve) => {
    if (auth.currentUser) return resolve(auth.currentUser);
    const unsub = onAuthStateChanged(auth, (user) => {
      unsub();
      resolve(user);
    });
  });
}

export async function createOrGetTrackLink(targetUrl, existingId = null) {
  const user = await getCurrentUser();
  const ownerUid = user ? user.uid : null;

  if (existingId) {
    const ref = doc(db, COLLECTION, existingId);
    const snap = await getDoc(ref);
    if (snap.exists() && snap.data().url === targetUrl) {
      return { id: existingId, clicks: snap.data().clicks || 0 };
    }
  }

  const id = Math.random().toString(36).slice(2, 9);
  const ref = doc(db, COLLECTION, id);
  await setDoc(ref, {
    url: targetUrl,
    clicks: 0,
    ownerUid,
    createdAt: serverTimestamp()
  });

  return { id, clicks: 0 };
}

export async function handleTrackRedirect(redirectId, onOwnerStats) {
  const ref = doc(db, COLLECTION, redirectId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;

  const data = snap.data();
  await updateDoc(ref, { clicks: increment(1) });
  const newClicks = (data.clicks || 0) + 1;

  const user = await getCurrentUser();
  const isOwner = user && data.ownerUid && user.uid === data.ownerUid;

  if (isOwner) {
    onOwnerStats({ url: data.url, clicks: newClicks });
  } else {
    window.location.replace(data.url);
  }
}
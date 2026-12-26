import { 
  auth, 
  signOut, 
  onAuthStateChanged, 
  db, 
  doc, 
  getDoc, 
  setDoc,
  collection, 
  addDoc,
  updateDoc, 
  increment, 
  arrayUnion, 
  arrayRemove, 
  query, 
  orderBy, 
  onSnapshot,
  serverTimestamp
} from './firebase.js';

const feedContainer = document.getElementById('feed');
const publicPollsList = document.getElementById('publicPollsList');
const tabFeedGlobal = document.getElementById('tabFeedGlobal');
const tabFeedRecommended = document.getElementById('tabFeedRecommended');
const tabFeedPolls = document.getElementById('tabFeedPolls');
const feedRecommended = document.getElementById('feedRecommended');
const feedPolls = document.getElementById('feedPolls');

if (tabFeedGlobal && tabFeedRecommended && tabFeedPolls) {
  const switchFeedTab = (activeTab, activeView) => {
    [tabFeedGlobal, tabFeedRecommended, tabFeedPolls].forEach(tab => tab.classList.remove('active'));
    [feedContainer, feedRecommended, feedPolls].forEach(view => view.classList.add('hidden'));

    activeTab.classList.add('active');
    activeView.classList.remove('hidden');
  };

  tabFeedGlobal.addEventListener('click', () => switchFeedTab(tabFeedGlobal, feedContainer));
  tabFeedRecommended.addEventListener('click', () => switchFeedTab(tabFeedRecommended, feedRecommended));
  tabFeedPolls.addEventListener('click', () => switchFeedTab(tabFeedPolls, feedPolls));
}

const btnMenu = document.getElementById('btnMenu');
const bottomSheet = document.getElementById('bottomSheet');
const backdrop = document.getElementById('backdrop');
const userAvatar = document.getElementById('userAvatar');
const userAvatarMobile = document.getElementById('userAvatarMobile');
const btnProfile = document.getElementById('btnProfile');
const btnAddPost = document.getElementById('btnAddPost');
const logoutBtn = document.getElementById('logoutBtn');
const authDialogBackdrop = document.getElementById('authDialogBackdrop');
const authDialogCancel = document.getElementById('authDialogCancel');

if (authDialogCancel) {
  authDialogCancel.addEventListener('click', () => {
    authDialogBackdrop.classList.remove('active');
  });
}

const topToast = document.getElementById('topToast');
let toastTimeout = null;

function showTopToast(message) {
  if (!topToast) return;
  topToast.textContent = message;
  topToast.classList.add('active');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    topToast.classList.remove('active');
  }, 2000);
}

const postDetailOverlay = document.getElementById('postDetailOverlay');
const closePostDetailBtn = document.getElementById('closePostDetailBtn');
const postDetailContent = document.getElementById('postDetailContent');
const postCommentsList = document.getElementById('postCommentsList');
const commentForm = document.getElementById('commentForm');
const commentInput = document.getElementById('commentInput');

let activeDetailPostId = null;
let unsubscribeComments = null;

function closePostDetail() {
  if (postDetailOverlay) postDetailOverlay.classList.add('hidden');
  activeDetailPostId = null;
  if (unsubscribeComments) {
    unsubscribeComments();
    unsubscribeComments = null;
  }
}

if (closePostDetailBtn) {
  closePostDetailBtn.addEventListener('click', closePostDetail);
}

function openPostDetail(postId, post) {
  if (!postDetailOverlay) return;
  activeDetailPostId = postId;
  postDetailOverlay.classList.remove('hidden');

  postDetailContent.innerHTML = `
    <div class="post" style="margin-bottom: 0;">
      <div class="post-header">
        <div class="post-author-box clickable" id="detailAuthorBox">
          <img src="${post.authorAvatar || 'icons/stock.png'}" class="post-author-avatar" id="detailAuthorAvatar" referrerpolicy="no-referrer" onerror="this.src='icons/stock.png'">
          <div class="post-author-details">
            <div class="post-author-name-row">
              <span class="post-author-name" id="detailAuthorName">${post.authorName || 'User'}</span>
            </div>
            <span class="post-time">${formatTimeAgo(post.createdAt)}</span>
          </div>
        </div>
        <span class="post-id">#${post.postNumber || '1'}</span>
      </div>
      ${post.text ? `<p class="post-text">${post.text}</p>` : ''}
      ${post.imageUrl ? `<img src="${post.imageUrl}" class="post-attachment-img" alt="Post photo">` : ''}
    </div>
  `;

  const detailAuthorBox = document.getElementById('detailAuthorBox');
  if (detailAuthorBox && post.authorId) {
    detailAuthorBox.addEventListener('click', () => {
      window.location.href = `profile.html?uid=${post.authorId}`;
    });
  }

  getAuthorMeta(post.authorId, post).then((meta) => {
    const imgEl = document.getElementById('detailAuthorAvatar');
    const nameEl = document.getElementById('detailAuthorName');
    if (imgEl && meta.avatarUrl) imgEl.src = meta.avatarUrl;
    if (nameEl && meta.displayName) nameEl.textContent = meta.displayName;
  });

  if (unsubscribeComments) unsubscribeComments();
  const commentsQuery = query(
    collection(db, 'posts', postId, 'comments'),
    orderBy('createdAt', 'asc')
  );

  unsubscribeComments = onSnapshot(commentsQuery, (snapshot) => {
    postCommentsList.innerHTML = '';
    if (snapshot.empty) {
      postCommentsList.innerHTML = '<p class="empty-state">No comments yet</p>';
      return;
    }

    snapshot.forEach((cDoc) => {
      const c = cDoc.data();
      const item = document.createElement('div');
      item.className = 'comment-item';
      item.innerHTML = `
        <img src="${c.authorAvatar || 'icons/stock.png'}" class="comment-avatar" referrerpolicy="no-referrer" onerror="this.src='icons/stock.png'">
        <div class="comment-body">
          <div class="comment-header">
            <span class="comment-author">${c.authorName || 'User'}</span>
            <span class="comment-time">${formatTimeAgo(c.createdAt)}</span>
          </div>
          <p class="comment-text">${c.text}</p>
        </div>
      `;
      if (c.authorId) {
        item.querySelector('.comment-avatar').addEventListener('click', () => {
          window.location.href = `profile.html?uid=${c.authorId}`;
        });
      }
      postCommentsList.appendChild(item);
    });
  });
}

if (commentForm) {
  commentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentUser) {
      authDialogBackdrop.classList.add('active');
      return;
    }
    const text = commentInput.value.trim();
    if (!text || !activeDetailPostId) return;

    commentInput.value = '';
    const cached = JSON.parse(localStorage.getItem('user_cached_profile') || 'null');
    const authorName = (cached && cached.displayName) || currentUser.displayName || 'User';
    const authorAvatar = (cached && cached.avatarUrl) || currentUser.photoURL || 'icons/stock.png';

    try {
      await addDoc(collection(db, 'posts', activeDetailPostId, 'comments'), {
        text: text,
        authorId: currentUser.uid,
        authorName: authorName,
        authorAvatar: authorAvatar,
        createdAt: serverTimestamp()
      });
      await updateDoc(doc(db, 'posts', activeDetailPostId), {
        commentsCount: increment(1)
      });
      await setDoc(doc(db, 'users', currentUser.uid), {
        commentsCount: increment(1)
      }, { merge: true });
    } catch (err) {
      console.error("Failed to post comment:", err);
    }
  });
}

const viewedSessionKey = 'viewed_post_ids';
const viewedPosts = new Set(JSON.parse(sessionStorage.getItem(viewedSessionKey) || '[]'));
const authorsMetaCache = new Map();
let currentUserFollowing = new Set();
let unsubscribeUserDoc = null;

async function toggleFollow(targetUid) {
  if (!currentUser) {
    authDialogBackdrop.classList.add('active');
    return;
  }
  if (!targetUid || targetUid === currentUser.uid) return;

  const isFollowing = currentUserFollowing.has(targetUid);
  const currentUserRef = doc(db, 'users', currentUser.uid);
  const targetUserRef = doc(db, 'users', targetUid);

  try {
    if (isFollowing) {
      await Promise.all([
        setDoc(currentUserRef, { following: arrayRemove(targetUid) }, { merge: true }),
        setDoc(targetUserRef, { followers: arrayRemove(currentUser.uid) }, { merge: true })
      ]);
    } else {
      await Promise.all([
        setDoc(currentUserRef, { following: arrayUnion(targetUid) }, { merge: true }),
        setDoc(targetUserRef, { followers: arrayUnion(currentUser.uid) }, { merge: true })
      ]);
    }
  } catch (err) {
    console.error("Follow toggle error:", err);
  }
}

function updateFollowButtonsUI() {
  document.querySelectorAll('.follow-btn[data-author-id]').forEach((btn) => {
    const authorId = btn.dataset.authorId;
    const isFollowing = currentUserFollowing.has(authorId);
    btn.textContent = isFollowing ? 'Following' : 'Follow';
    btn.classList.toggle('following', isFollowing);
  });
}

async function getAuthorMeta(authorId, post) {
  const fallback = {
    isVerified: Boolean(post.authorVerified || post.verifity || post.isVerified),
    avatarUrl: post.authorAvatar || 'icons/stock.png',
    displayName: post.authorName || 'User'
  };
  if (!authorId) return fallback;
  if (authorsMetaCache.has(authorId)) return authorsMetaCache.get(authorId);

  try {
    const userDoc = await getDoc(doc(db, 'users', authorId));
    if (userDoc.exists()) {
      const data = userDoc.data();
      const meta = {
        isVerified: Boolean(data.verifity || data.isVerified || fallback.isVerified),
        avatarUrl: data.avatarUrl || fallback.avatarUrl,
        displayName: data.displayName || fallback.displayName
      };
      authorsMetaCache.set(authorId, meta);
      return meta;
    }
  } catch (err) {
    console.error("Author meta error:", err);
  }
  authorsMetaCache.set(authorId, fallback);
  return fallback;
}

function formatTimeAgo(timestamp) {
  if (!timestamp) return 'just now';
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  const diffSec = Math.floor((new Date() - date) / 1000);

  if (diffSec < 60) {
    return diffSec <= 1 ? '1 second ago' : `${diffSec} seconds ago`;
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return diffMin === 1 ? '1 minute ago' : `${diffMin} minutes ago`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? '1 hour ago' : `${diffHours} hours ago`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return diffDays === 1 ? '1 day ago' : `${diffDays} days ago`;
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function markPostViewed(postId) {
  if (!viewedPosts.has(postId)) {
    viewedPosts.add(postId);
    sessionStorage.setItem(viewedSessionKey, JSON.stringify([...viewedPosts]));
    updateDoc(doc(db, 'posts', postId), {
      views: increment(1)
    }).catch((err) => console.error("View increment error:", err));
  }
}

let latestPostsCache = [];

function createPostElement(postId, post) {
  const likesList = post.likes || [];
  const isLiked = currentUser && likesList.includes(currentUser.uid);
  const likesCount = likesList.length;
  const commentsCount = post.commentsCount || 0;
  const viewsCount = post.views || 0;

  const isOwnPost = currentUser && post.authorId === currentUser.uid;
  const isFollowingAuthor = post.authorId && currentUserFollowing.has(post.authorId);

  const postElement = document.createElement('div');
  postElement.className = 'post';
  postElement.innerHTML = `
    <div class="post-header">
      <div class="post-author-box ${post.authorId ? 'clickable' : ''}">
        <img src="${post.authorAvatar || 'icons/stock.png'}" class="post-author-avatar" referrerpolicy="no-referrer" onerror="this.src='icons/stock.png'">
        <div class="post-author-details">
          <div class="post-author-name-row">
            <span class="post-author-name">${post.authorName || 'User'}</span>
            <img src="icons/verifity.png" class="verifity-badge-img hidden" alt="Verified">
          </div>
          <span class="post-time">${formatTimeAgo(post.createdAt)}</span>
        </div>
      </div>
      <div class="post-header-actions">
        ${post.authorId && !isOwnPost ? `
          <button class="follow-btn ${isFollowingAuthor ? 'following' : ''}" data-author-id="${post.authorId}">
            ${isFollowingAuthor ? 'Following' : 'Follow'}
          </button>
        ` : ''}
        <span class="post-id">#${post.postNumber || '1'}</span>
      </div>
    </div>
    ${post.text ? `<p class="post-text">${post.text}</p>` : ''}
    ${post.imageUrl ? `<img src="${post.imageUrl}" class="post-attachment-img" alt="Post photo">` : ''}
    <div class="post-footer">
      <button class="post-action-btn like-btn" data-id="${postId}">
        <img src="${isLiked ? 'icons/heart-on.png' : 'icons/heart-off.png'}" alt="Like">
        <span>${likesCount}</span>
      </button>
      <button class="post-action-btn comment-btn" data-id="${postId}">
        <img src="icons/coment.png" alt="Comments">
        <span>${commentsCount}</span>
      </button>
      <button class="post-action-btn share-btn" data-id="${postId}">
        <img src="icons/share.png" alt="Share">
      </button>
      <div class="post-action-btn views-badge">
        <img src="icons/view.png" alt="Views">
        <span>${viewsCount}</span>
      </div>
    </div>
  `;

  const authorBox = postElement.querySelector('.post-author-box');
  if (authorBox && post.authorId) {
    authorBox.addEventListener('click', () => {
      window.location.href = `profile.html?uid=${post.authorId}`;
    });
  }

  const followBtn = postElement.querySelector('.follow-btn');
  if (followBtn && post.authorId) {
    followBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFollow(post.authorId);
    });
  }

  const likeBtn = postElement.querySelector('.like-btn');
  likeBtn.addEventListener('click', async () => {
    if (!currentUser) {
      authDialogBackdrop.classList.add('active');
      return;
    }
    const postRef = doc(db, 'posts', postId);
    if (isLiked) {
      await updateDoc(postRef, { likes: arrayRemove(currentUser.uid) });
    } else {
      await updateDoc(postRef, { likes: arrayUnion(currentUser.uid) });
    }
  });

  const commentBtn = postElement.querySelector('.comment-btn');
  if (commentBtn) {
    commentBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPostDetail(postId, post);
    });
  }

  postElement.addEventListener('click', (e) => {
    if (e.target.closest('button') || e.target.closest('.post-author-box')) return;
    openPostDetail(postId, post);
  });

  const shareBtn = postElement.querySelector('.share-btn');
  shareBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const shareUrl = `${window.location.origin}${window.location.pathname}#${postId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showTopToast('Link copied!');
    } catch (err) {
      console.error("Copy failed:", err);
    }
  });

  const verifityBadge = postElement.querySelector('.verifity-badge-img');
  const avatarImg = postElement.querySelector('.post-author-avatar');
  const authorNameEl = postElement.querySelector('.post-author-name');
  getAuthorMeta(post.authorId, post).then((meta) => {
    if (meta.isVerified && verifityBadge) verifityBadge.classList.remove('hidden');
    if (meta.avatarUrl && avatarImg) avatarImg.src = meta.avatarUrl;
    if (meta.displayName && authorNameEl) authorNameEl.textContent = meta.displayName;
  });

  return postElement;
}

function renderRecommendedFeed(posts) {
  if (!feedRecommended) return;
  feedRecommended.innerHTML = '';

  if (!posts.length) {
    feedRecommended.innerHTML = '<p class="empty-state">No recommendations yet</p>';
    return;
  }

  const authorAffinity = new Map();
  if (currentUser) {
    posts.forEach(({ data }) => {
      const aid = data.authorId;
      if (!aid) return;
      const likedByMe = Array.isArray(data.likes) && data.likes.includes(currentUser.uid);
      if (likedByMe) {
        authorAffinity.set(aid, (authorAffinity.get(aid) || 0) + 5);
      }
      if (currentUserFollowing.has(aid)) {
        authorAffinity.set(aid, (authorAffinity.get(aid) || 0) + 8);
      }
    });
  }

  const nowMs = Date.now();
  const ranked = [...posts]
    .map((item) => {
      const d = item.data;
      const likes = (d.likes || []).length;
      const comments = d.commentsCount || 0;
      const affinity = d.authorId ? (authorAffinity.get(d.authorId) || 0) : 0;
      const createdMs = d.createdAt && d.createdAt.toMillis ? d.createdAt.toMillis() : 0;
      const ageDays = createdMs ? (nowMs - createdMs) / 86400000 : 30;
      const freshnessBonus = Math.max(0, 7 - ageDays);
      const score = (affinity * 4) + (likes * 2) + (comments * 3) + freshnessBonus;
      return { ...item, score };
    })
    .sort((a, b) => b.score - a.score);

  ranked.forEach(({ id, data }) => {
    feedRecommended.appendChild(createPostElement(id, data));
  });
}

// Real-time public feed
const postsQuery = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));
onSnapshot(postsQuery, (snapshot) => {
  feedContainer.innerHTML = '';
  latestPostsCache = [];

  if (snapshot.empty) {
    feedContainer.innerHTML = '<p class="empty-state">No posts yet</p>';
    renderRecommendedFeed([]);
    return;
  }

  snapshot.forEach((postDoc) => {
    const post = postDoc.data();
    const postId = postDoc.id;
    markPostViewed(postId);
    latestPostsCache.push({ id: postId, data: post });
    feedContainer.appendChild(createPostElement(postId, post));
  });

  renderRecommendedFeed(latestPostsCache);
});

function setAvatarSrc(src) {
  if (userAvatar) userAvatar.src = src;
  if (userAvatarMobile) userAvatarMobile.src = src;
}

// Instant render from local cache to prevent avatar flickering
const cachedProfile = JSON.parse(localStorage.getItem('user_cached_profile') || 'null');
if (cachedProfile && cachedProfile.avatarUrl) {
  setAvatarSrc(cachedProfile.avatarUrl);
}

let currentUser = null;

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  updateHeaderAvatar(user);
  loadPublicSurveys();

  if (unsubscribeUserDoc) {
    unsubscribeUserDoc();
    unsubscribeUserDoc = null;
  }

  if (user) {
    unsubscribeUserDoc = onSnapshot(doc(db, 'users', user.uid), (docSnap) => {
      const data = docSnap.exists() ? docSnap.data() : {};
      currentUserFollowing = new Set(data.following || []);
      updateFollowButtonsUI();
      if (data.avatarUrl) {
        setAvatarSrc(data.avatarUrl);
      }
    });
  } else {
    currentUserFollowing = new Set();
    updateFollowButtonsUI();
  }
});

// Real-time public polls feed
let cachedSurveysSnapshot = null;

function renderSurveysFeed(snapshot) {
  if (!publicPollsList) return;
  publicPollsList.innerHTML = '';

  if (snapshot.empty) {
    publicPollsList.innerHTML = '<p class="empty-state">No polls available</p>';
    return;
  }

  snapshot.forEach((docSnap) => {
    const survey = docSnap.data();
    const surveyId = docSnap.id;

    const isCompleted = Boolean(
      currentUser && 
      survey.voters && 
      (survey.voters[currentUser.uid] !== undefined || (Array.isArray(survey.completedUsers) && survey.completedUsers.includes(currentUser.uid)))
    );

    const welcomeImg = (survey.welcome && survey.welcome.image) || null;
    const title = (survey.hasWelcome && survey.welcome?.title) || survey.question || 'Community Survey';
    const desc = (survey.hasWelcome && survey.welcome?.description) || '';
    const qCount = survey.totalQuestions || (survey.questions ? survey.questions.length : 1);
    const votesCount = survey.totalVotes || 0;

    const card = document.createElement('div');
    card.className = 'public-poll-card';
    card.innerHTML = `
      ${welcomeImg ? `
        <div class="poll-cover-wrap">
          <img src="${welcomeImg}" class="poll-cover-img" alt="Poll cover">
        </div>
      ` : ''}
      <div class="poll-card-body">
        <div class="poll-card-top">
          <div class="poll-author-info">
            <img src="${survey.authorAvatar || 'icons/stock.png'}" class="poll-author-avatar" referrerpolicy="no-referrer">
            <span>${survey.authorName || 'Creator'}</span>
          </div>
          ${isCompleted 
            ? `<span class="poll-badge-status completed">✓ Completed</span>` 
            : `<span class="poll-badge-status active">Active Poll</span>`
          }
        </div>

        <h3 class="poll-card-headline">${title}</h3>
        ${desc ? `<p class="poll-card-desc">${desc}</p>` : ''}

        <div class="poll-card-footer">
          <div class="poll-stats-meta">
            <span>${qCount} Questions</span>
            <span>•</span>
            <span>${votesCount} Votes</span>
          </div>
          <button class="btn-open-poll ${isCompleted ? 'done' : ''}" data-id="${surveyId}">
            ${isCompleted ? 'View Results' : 'Take Poll →'}
          </button>
        </div>
      </div>
    `;

    card.querySelector('.btn-open-poll').addEventListener('click', () => {
      window.location.href = `analysis/take-survey.html?id=${surveyId}`;
    });

    publicPollsList.appendChild(card);
  });
}

function loadPublicSurveys() {
  const surveysFeedQuery = query(collection(db, 'surveys'), orderBy('createdAt', 'desc'));
  onSnapshot(surveysFeedQuery, (snapshot) => {
    cachedSurveysSnapshot = snapshot;
    renderSurveysFeed(snapshot);
  });
}

function requireAuth(callback) {
  if (!currentUser) {
    window.location.href = 'login.html';
    return;
  }
  callback();
}

// Navigate to profile via bottom nav icon or top header avatar ✨
btnProfile.addEventListener('click', () => {
  requireAuth(() => {
    window.location.href = 'profile.html';
  });
});

userAvatar.addEventListener('click', () => {
  requireAuth(() => {
    window.location.href = 'profile.html';
  });
});

const btnAddPostDesktop = document.getElementById('btnAddPostDesktop');
const newPostModal = document.getElementById('newPostModal');
const closeNewPostModal = document.getElementById('closeNewPostModal');
const modalAuthorAvatar = document.getElementById('modalAuthorAvatar');
const modalAuthorName = document.getElementById('modalAuthorName');
const modalPostText = document.getElementById('modalPostText');
const modalPhotoInput = document.getElementById('modalPhotoInput');
const modalPreviewContainer = document.getElementById('modalPreviewContainer');
const modalPreviewImg = document.getElementById('modalPreviewImg');
const modalRemoveImgBtn = document.getElementById('modalRemoveImgBtn');
const modalPublishBtn = document.getElementById('modalPublishBtn');

let selectedPostImageDataUrl = null;

function openNewPostModal() {
  if (!currentUser) {
    authDialogBackdrop.classList.add('active');
    return;
  }
  const cached = JSON.parse(localStorage.getItem('user_cached_profile') || 'null');
  modalAuthorAvatar.src = (cached && cached.avatarUrl) || currentUser.photoURL || 'icons/stock.png';
  modalAuthorName.textContent = (cached && cached.displayName) || currentUser.displayName || 'User';
  newPostModal.classList.add('active');
  setTimeout(() => modalPostText.focus(), 100);
}

function hideNewPostModal() {
  if (newPostModal) newPostModal.classList.remove('active');
}

function clearModalComposer() {
  modalPostText.value = '';
  selectedPostImageDataUrl = null;
  modalPhotoInput.value = '';
  modalPreviewImg.src = '';
  modalPreviewContainer.classList.add('hidden');
}

if (btnAddPost) btnAddPost.addEventListener('click', openNewPostModal);
if (btnAddPostDesktop) btnAddPostDesktop.addEventListener('click', openNewPostModal);
if (closeNewPostModal) closeNewPostModal.addEventListener('click', hideNewPostModal);

if (newPostModal) {
  newPostModal.addEventListener('click', (e) => {
    if (e.target === newPostModal) hideNewPostModal();
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && newPostModal && newPostModal.classList.contains('active')) {
    hideNewPostModal();
  }
});

if (modalPhotoInput) {
  modalPhotoInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      selectedPostImageDataUrl = reader.result;
      modalPreviewImg.src = selectedPostImageDataUrl;
      modalPreviewContainer.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  });
}

if (modalRemoveImgBtn) {
  modalRemoveImgBtn.addEventListener('click', () => {
    selectedPostImageDataUrl = null;
    modalPhotoInput.value = '';
    modalPreviewImg.src = '';
    modalPreviewContainer.classList.add('hidden');
  });
}

if (modalPublishBtn) {
  modalPublishBtn.addEventListener('click', async () => {
    if (!currentUser) {
      authDialogBackdrop.classList.add('active');
      return;
    }

    const text = modalPostText.value.trim();
    if (!text && !selectedPostImageDataUrl) {
      showTopToast('Write something or attach a photo');
      return;
    }

    modalPublishBtn.disabled = true;
    modalPublishBtn.textContent = 'Publishing...';

    const cached = JSON.parse(localStorage.getItem('user_cached_profile') || 'null');
    const authorName = (cached && cached.displayName) || currentUser.displayName || 'User';
    const authorAvatar = (cached && cached.avatarUrl) || currentUser.photoURL || 'icons/stock.png';

    const nextPostNumber = latestPostsCache.reduce((max, item) => {
      const n = Number(item.data.postNumber) || 0;
      return n > max ? n : max;
    }, 0) + 1;

    try {
      await addDoc(collection(db, 'posts'), {
        postNumber: nextPostNumber,
        text,
        imageUrl: selectedPostImageDataUrl || '',
        authorId: currentUser.uid,
        authorName,
        authorAvatar,
        likes: [],
        commentsCount: 0,
        views: 0,
        createdAt: serverTimestamp()
      });

      clearModalComposer();
      hideNewPostModal();
      showTopToast('Post published!');
    } catch (err) {
      console.error('Publish failed:', err);
      showTopToast('Failed to publish post');
    } finally {
      modalPublishBtn.disabled = false;
      modalPublishBtn.textContent = 'Publish';
    }
  });
}

logoutBtn.addEventListener('click', async () => {
  localStorage.removeItem('user_cached_profile');
  await signOut(auth);
  closeMenu();
  window.location.href = 'login.html';
});

btnMenu.addEventListener('click', () => {
  bottomSheet.classList.add('active');
  backdrop.classList.add('active');
});

backdrop.addEventListener('click', closeMenu);

function closeMenu() {
  bottomSheet.classList.remove('active');
  backdrop.classList.remove('active');
}

function updateHeaderAvatar(user) {
  const cached = JSON.parse(localStorage.getItem('user_cached_profile') || 'null');
  if (cached && cached.avatarUrl) {
    setAvatarSrc(cached.avatarUrl);
  } else if (user && user.photoURL) {
    setAvatarSrc(user.photoURL);
  } else {
    setAvatarSrc('icons/stock.png');
  }
}

const comingSoonBindings = [
  ['btnFollowersDesktop', 'My Followers coming soon'],
  ['btnFollowersMobile', 'My Followers coming soon'],
  ['btnNotificationsDesktop', 'Notifications coming soon'],
  ['btnNotificationsMobile', 'Notifications coming soon'],
  ['btnArtCornerDesktop', 'Art Corner coming soon'],
  ['btnArtCornerMobile', 'Art Corner coming soon'],
  ['btnAboutDesktop', 'my unistream blog • Created by Kai Klimenko'],
  ['btnAboutMobile', 'my unistream blog • Created by Kai Klimenko']
];

comingSoonBindings.forEach(([id, msg]) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('click', () => {
    closeMenu();
    showTopToast(msg);
  });
});

// Hide global page loader once assets are ready
const pageLoader = document.getElementById('pageLoader');
if (pageLoader) {
  window.addEventListener('load', () => {
    pageLoader.classList.add('hidden-loader');
    setTimeout(() => pageLoader.remove(), 400);
  });
}
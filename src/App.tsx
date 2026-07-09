import React, { useState, useEffect, Component, ErrorInfo, ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Loader2, ExternalLink, Star, CheckCircle2, XCircle, ShoppingBag, Info, Trophy, Bookmark, BookmarkCheck, LogIn, LogOut, AlertTriangle, Package, MessageSquare, ShieldCheck, Filter, ArrowUpDown, Settings } from 'lucide-react';
import { searchProducts, SearchResult, ProductRecommendation } from './lib/gemini';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { collection, doc, setDoc, deleteDoc, onSnapshot, query, serverTimestamp, getDocFromServer } from 'firebase/firestore';
import { auth, db } from './firebase';

const extractNumber = (str: string) => {
  if (!str) return 0;
  const match = str.match(/[\d,.]+/);
  if (!match) return 0;
  return parseFloat(match[0].replace(/,/g, ''));
};

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo?: any[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if(error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration. ");
    }
  }
}
testConnection();

class ErrorBoundary extends Component<{children: ReactNode}, {hasError: boolean, error: Error | null}> {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-6">
          <div className="bg-white p-8 rounded-3xl shadow-sm border border-red-200 max-w-lg w-full">
            <div className="flex items-center gap-3 text-red-600 mb-4">
              <AlertTriangle className="w-8 h-8" />
              <h2 className="text-2xl font-bold">Something went wrong</h2>
            </div>
            <p className="text-neutral-600 mb-6">The application encountered an unexpected error.</p>
            <pre className="bg-neutral-100 p-4 rounded-xl text-xs text-neutral-800 overflow-auto max-h-64 mb-6 whitespace-pre-wrap">
              {this.state.error?.message}
            </pre>
            <button
              onClick={() => window.location.reload()}
              className="bg-neutral-900 hover:bg-neutral-800 text-white px-6 py-2.5 rounded-xl font-medium transition-colors w-full"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ProductCard({ item, index, isBest = false, isBookmarked = false, onToggleBookmark }: { item: ProductRecommendation, index?: number, isBest?: boolean, isBookmarked?: boolean, onToggleBookmark?: () => void }) {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: (index || 0) * 0.1 }}
      className={`bg-white rounded-3xl p-6 md:p-8 shadow-sm border overflow-hidden relative ${isBest ? 'border-amber-300 ring-4 ring-amber-50' : 'border-neutral-200/60'}`}
    >
      <div className={`absolute top-0 left-0 w-2 h-full ${isBest ? 'bg-amber-400' : 'bg-blue-600'}`}></div>
      
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            {isBest ? (
              <span className="bg-amber-100 text-amber-800 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" />
                #1 Top Hidden Gem
              </span>
            ) : index !== undefined ? (
              <span className="bg-blue-100 text-blue-800 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                Alternative {index}
              </span>
            ) : null}
          </div>
          <h3 className="text-2xl font-bold text-neutral-900 mb-2">{item.name}</h3>
          <div className="flex flex-wrap items-center gap-4 text-sm font-medium">
            <span className="bg-green-50 text-green-700 px-3 py-1 rounded-lg border border-green-200/50 flex items-center gap-1.5">
              <span className="text-green-600">$</span>
              {item.price}
            </span>
            <span className="bg-amber-50 text-amber-700 px-3 py-1 rounded-lg border border-amber-200/50 flex items-center gap-1.5">
              <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
              {item.rating}
            </span>
            <span className="bg-purple-50 text-purple-700 px-3 py-1 rounded-lg border border-purple-200/50 flex items-center gap-1.5">
              <Package className="w-4 h-4 text-purple-500" />
              {item.availability}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 self-start md:self-center shrink-0">
          {onToggleBookmark && (
            <button
              onClick={onToggleBookmark}
              className={`p-2.5 rounded-xl border transition-colors ${isBookmarked ? 'bg-blue-50 border-blue-200 text-blue-600' : 'bg-white border-neutral-200 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-50'}`}
              title={isBookmarked ? "Remove Bookmark" : "Save Bookmark"}
            >
              {isBookmarked ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
            </button>
          )}
          <a
            href={item.storeUrl || `https://www.google.com/search?q=${encodeURIComponent(item.name + ' buy')}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`text-white px-5 py-2.5 rounded-xl font-medium transition-colors flex items-center gap-2 ${isBest ? 'bg-amber-500 hover:bg-amber-600' : 'bg-neutral-900 hover:bg-neutral-800'}`}
          >
            Find Product
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        <div className="space-y-6">
          <div>
            <h4 className="font-semibold text-neutral-900 mb-3 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-500" />
              Pros
            </h4>
            <ul className="space-y-2">
              {item.pros.map((pro, i) => (
                <li key={i} className="flex items-start gap-2 text-neutral-600">
                  <span className="text-green-500 mt-1">•</span>
                  <span>{pro}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-neutral-900 mb-3 flex items-center gap-2">
              <XCircle className="w-5 h-5 text-red-500" />
              Cons
            </h4>
            <ul className="space-y-2">
              {item.cons.map((con, i) => (
                <li key={i} className="flex items-start gap-2 text-neutral-600">
                  <span className="text-red-500 mt-1">•</span>
                  <span>{con}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-neutral-900 mb-3 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-blue-500" />
              People's Reviews
            </h4>
            <p className="text-neutral-600 text-sm leading-relaxed italic border-l-2 border-blue-200 pl-3 mb-6">
              "{item.userReviewsSummary}"
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-neutral-900 mb-3 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-500" />
              Reliability & Build
            </h4>
            <p className="text-neutral-600 text-sm leading-relaxed">
              {item.reliability}
            </p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-neutral-50 rounded-2xl p-5 border border-neutral-100">
            <h4 className="font-semibold text-neutral-900 mb-3">Key Features</h4>
            <ul className="space-y-2">
              {item.keyFeatures.map((feature, i) => (
                <li key={i} className="flex items-start gap-2 text-neutral-600 text-sm">
                  <div className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-1.5 shrink-0" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>
          
          <div>
            <h4 className="font-semibold text-neutral-900 mb-2">The Verdict</h4>
            <p className="text-neutral-600 text-sm leading-relaxed">
              {item.verdict}
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

function AppContent() {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchProgress, setSearchProgress] = useState(0);
  const [searchStep, setSearchStep] = useState('');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  const [maxPrice, setMaxPrice] = useState<number | ''>('');
  const [minRating, setMinRating] = useState<number | ''>('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc' | 'rating_desc'>('default');

  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [bookmarks, setBookmarks] = useState<Record<string, any>>({});
  const [viewMode, setViewMode] = useState<'search' | 'bookmarks'>('search');
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem('gemini_api_key')) {
      setShowSettings(true);
    }
  }, []);

  if (asyncError) {
    throw asyncError;
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAuthReady || !user) {
      setBookmarks({});
      return;
    }

    const path = `users/${user.uid}/bookmarks`;
    const q = query(collection(db, path));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const newBookmarks: Record<string, any> = {};
      snapshot.docs.forEach(doc => {
        newBookmarks[doc.id] = { id: doc.id, ...doc.data() };
      });
      setBookmarks(newBookmarks);
    }, (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        setAsyncError(e as Error);
      }
    });

    return () => unsubscribe();
  }, [user, isAuthReady]);

  const login = async () => {
    setIsLoggingIn(true);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login failed", error);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      setViewMode('search');
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  const getBookmarkId = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 50);

  const toggleBookmark = async (item: ProductRecommendation) => {
    if (!user) {
      login();
      return;
    }

    const bookmarkId = getBookmarkId(item.name);
    const path = `users/${user.uid}/bookmarks/${bookmarkId}`;

    if (bookmarks[bookmarkId]) {
      try {
        await deleteDoc(doc(db, path));
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.DELETE, path);
        } catch (e) {
          setAsyncError(e as Error);
        }
      }
    } else {
      try {
        await setDoc(doc(db, path), {
          name: item.name,
          price: item.price,
          rating: item.rating,
          availability: item.availability || 'Unknown',
          storeUrl: item.storeUrl || `https://www.google.com/search?q=${encodeURIComponent(item.name + ' buy')}`,
          userReviewsSummary: item.userReviewsSummary || 'No reviews summarized.',
          reliability: item.reliability || 'Not assessed.',
          keyFeatures: item.keyFeatures,
          pros: item.pros,
          cons: item.cons,
          verdict: item.verdict,
          createdAt: serverTimestamp()
        });
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, path);
        } catch (e) {
          setAsyncError(e as Error);
        }
      }
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    if (!apiKey.trim()) {
      setError("Please configure your Gemini API key in Settings.");
      return;
    }

    setIsSearching(true);
    setError(null);
    setResult(null);
    setSearchProgress(0);
    setMaxPrice('');
    setMinRating('');
    setInStockOnly(false);
    setSortBy('default');
    
    const loadingSteps = [
      "Scouring niche subreddits and forums...",
      "Analyzing independent reviews...",
      "Verifying live prices on Amazon & Flipkart...",
      "Checking stock availability...",
      "Finalizing top recommendations..."
    ];
    setSearchStep(loadingSteps[0]);

    const progressInterval = setInterval(() => {
      setSearchProgress(prev => {
        if (prev >= 95) return 95;
        return prev + (Math.random() * 5 + 2);
      });
    }, 1000);

    const stepInterval = setInterval(() => {
      setSearchStep(prev => {
        const currentIndex = loadingSteps.indexOf(prev);
        if (currentIndex < loadingSteps.length - 1) {
          return loadingSteps[currentIndex + 1];
        }
        return prev;
      });
    }, 4000);

    try {
      const data = await searchProducts(searchQuery, apiKey);
      setSearchProgress(100);
      setSearchStep("Done!");
      setTimeout(() => {
        setResult(data);
        setViewMode('search');
        setIsSearching(false);
      }, 500);
    } catch (err: any) {
      setError(err.message || "An error occurred while searching.");
      setIsSearching(false);
    } finally {
      clearInterval(progressInterval);
      clearInterval(stepInterval);
    }
  };

  const filterAndSort = (products: ProductRecommendation[]) => {
    let filtered = products.filter(p => {
      const price = extractNumber(p.price);
      const rating = extractNumber(p.rating);
      const isAvailable = p.availability.toLowerCase().includes('in stock') || p.availability.toLowerCase().includes('available');
      
      if (maxPrice !== '' && price > (maxPrice as number)) return false;
      if (minRating !== '' && rating < (minRating as number)) return false;
      if (inStockOnly && !isAvailable) return false;
      return true;
    });

    if (sortBy === 'price_asc') filtered.sort((a, b) => extractNumber(a.price) - extractNumber(b.price));
    if (sortBy === 'price_desc') filtered.sort((a, b) => extractNumber(b.price) - extractNumber(a.price));
    if (sortBy === 'rating_desc') filtered.sort((a, b) => extractNumber(b.rating) - extractNumber(a.rating));

    return filtered;
  };

  let displayGems: ReactNode = null;
  let displayMainstream: ReactNode = null;

  if (result) {
    const filteredMainstream = filterAndSort(result.mainstreamProducts || []);
    
    if (sortBy !== 'default') {
      const allGems = filterAndSort([result.bestProduct, ...result.alternatives]);
      displayGems = (
        <section className="space-y-6 pt-8">
          <h2 className="text-2xl font-bold tracking-tight">Sorted Recommendations</h2>
          <div className="grid gap-6">
            {allGems.map((item, index) => (
              <ProductCard key={index} item={item} isBookmarked={!!bookmarks[getBookmarkId(item.name)]} onToggleBookmark={() => toggleBookmark(item)} />
            ))}
            {allGems.length === 0 && <p className="text-neutral-500">No products match your filters.</p>}
          </div>
        </section>
      );
    } else {
      const filteredBest = filterAndSort([result.bestProduct]);
      const filteredAlts = filterAndSort(result.alternatives);
      
      displayGems = (
        <>
          {filteredBest.length > 0 && (
            <section className="space-y-6 pt-8">
              <h2 className="text-2xl font-bold tracking-tight">The Absolute Best Hidden Gem</h2>
              <ProductCard item={filteredBest[0]} isBest={true} isBookmarked={!!bookmarks[getBookmarkId(filteredBest[0].name)]} onToggleBookmark={() => toggleBookmark(filteredBest[0])} />
            </section>
          )}
          {filteredAlts.length > 0 && (
            <section className="space-y-6 pt-8">
              <h2 className="text-2xl font-bold tracking-tight">Strong Alternatives</h2>
              <div className="grid gap-6">
                {filteredAlts.map((item, index) => (
                  <ProductCard key={index} item={item} index={index + 1} isBookmarked={!!bookmarks[getBookmarkId(item.name)]} onToggleBookmark={() => toggleBookmark(item)} />
                ))}
              </div>
            </section>
          )}
          {filteredBest.length === 0 && filteredAlts.length === 0 && (
            <p className="text-neutral-500 pt-8">No products match your filters.</p>
          )}
        </>
      );
    }

    displayMainstream = filteredMainstream.length > 0 && (
      <section className="space-y-6 pt-8 border-t border-neutral-200">
        <h2 className="text-2xl font-bold tracking-tight">Top Mainstream Choices</h2>
        <p className="text-neutral-600">The popular, generic options everyone knows about, for comparison.</p>
        <div className="grid gap-6">
          {filteredMainstream.map((item, index) => (
            <ProductCard key={`mainstream-${index}`} item={item} isBookmarked={!!bookmarks[getBookmarkId(item.name)]} onToggleBookmark={() => toggleBookmark(item)} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 font-sans selection:bg-blue-200">
      <nav className="p-4 md:px-8 flex justify-between items-center max-w-5xl mx-auto">
        <div className="flex items-center gap-2 font-bold text-lg text-neutral-900 cursor-pointer" onClick={() => setViewMode('search')}>
          <ShoppingBag className="w-5 h-5 text-blue-600" />
          Product Scout
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={() => setShowSettings(true)}
            className="flex items-center gap-2 text-sm font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Settings</span>
          </button>
          {user ? (
            <>
              <button 
                onClick={() => setViewMode(viewMode === 'bookmarks' ? 'search' : 'bookmarks')}
                className={`flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-full transition-colors ${viewMode === 'bookmarks' ? 'bg-blue-100 text-blue-700' : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'}`}
              >
                <Bookmark className="w-4 h-4" />
                <span className="hidden sm:inline">Bookmarks</span>
                <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.5 rounded-full">{Object.keys(bookmarks).length}</span>
              </button>
              <button onClick={logout} className="flex items-center gap-2 text-sm font-medium text-neutral-500 hover:text-neutral-900 transition-colors">
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </>
          ) : (
            <button onClick={login} disabled={isLoggingIn} className="flex items-center gap-2 text-sm font-medium bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50 px-4 py-2 rounded-full transition-colors disabled:opacity-50">
              {isLoggingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              {isLoggingIn ? 'Signing In...' : 'Sign In'}
            </button>
          )}
        </div>
      </nav>

      <header className="p-6 md:p-8 max-w-5xl mx-auto">
        <motion.div 
          layout
          className={`flex flex-col ${result || isSearching || viewMode === 'bookmarks' ? 'items-start' : 'items-center justify-center min-h-[70vh]'}`}
        >
          <motion.div layout className="flex items-center gap-3 mb-8">
            <div className="bg-blue-600 p-2.5 rounded-xl text-white shadow-lg shadow-blue-600/20">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-neutral-900">
                Product Scout
              </h1>
              <p className="text-blue-600 font-medium text-sm mt-1">Deep Web Hidden Gems</p>
            </div>
          </motion.div>

          {viewMode === 'search' && (
            <motion.form 
              layout
              onSubmit={handleSearch}
              className="w-full max-w-2xl relative group"
            >
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-neutral-400 group-focus-within:text-blue-500 transition-colors" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="What are you looking for? (e.g., Underrated espresso machines under $500)"
                className="w-full pl-12 pr-40 py-4 bg-white border border-neutral-200 rounded-2xl shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-lg"
                disabled={isSearching}
              />
              <div className="absolute inset-y-2 right-2 flex items-center">
                <button
                  type="submit"
                  disabled={isSearching || !searchQuery.trim()}
                  className="bg-neutral-900 hover:bg-neutral-800 text-white px-6 py-2 rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 h-full"
                >
                  {isSearching ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="hidden sm:inline">Searching...</span>
                    </>
                  ) : (
                    <span>Find Gems</span>
                  )}
                </button>
              </div>
            </motion.form>
          )}

          {error && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6 p-4 bg-red-50 text-red-700 rounded-xl border border-red-100 flex items-start gap-3 w-full max-w-2xl"
            >
              <Info className="w-5 h-5 shrink-0 mt-0.5" />
              <p>{error}</p>
            </motion.div>
          )}
        </motion.div>
      </header>

      <main className="max-w-5xl mx-auto px-6 md:px-8 pb-24">
        <AnimatePresence mode="wait">
          {viewMode === 'bookmarks' ? (
            <motion.div
              key="bookmarks-view"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-8"
            >
              <div className="flex items-center gap-3 border-b border-neutral-200 pb-4">
                <Bookmark className="w-6 h-6 text-blue-600" />
                <h2 className="text-2xl font-bold tracking-tight">Your Saved Gems</h2>
              </div>
              
              {Object.keys(bookmarks).length === 0 ? (
                <div className="text-center py-20 bg-white rounded-3xl border border-neutral-200 border-dashed">
                  <Bookmark className="w-12 h-12 text-neutral-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-neutral-900 mb-2">No bookmarks yet</h3>
                  <p className="text-neutral-500">Search for products and save the ones you like!</p>
                  <button 
                    onClick={() => setViewMode('search')}
                    className="mt-6 text-blue-600 font-medium hover:underline"
                  >
                    Go search
                  </button>
                </div>
              ) : (
                <div className="grid gap-6">
                  {Object.values(bookmarks).map((item) => (
                    <ProductCard 
                      key={item.id} 
                      item={item as ProductRecommendation} 
                      isBookmarked={true}
                      onToggleBookmark={() => toggleBookmark(item as ProductRecommendation)}
                    />
                  ))}
                </div>
              )}
            </motion.div>
          ) : (
            <>
              {isSearching && (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center justify-center py-20 text-neutral-500 space-y-8 w-full max-w-md mx-auto"
                >
                  <div className="relative">
                    <div className="absolute inset-0 bg-blue-100 rounded-full animate-ping opacity-75"></div>
                    <div className="relative bg-white p-4 rounded-full shadow-sm border border-neutral-100">
                      <Search className="w-8 h-8 text-blue-600 animate-pulse" />
                    </div>
                  </div>
                  
                  <div className="w-full space-y-3 text-center">
                    <div className="flex justify-between text-sm font-medium text-neutral-700 mb-1 px-1">
                      <span>{searchStep}</span>
                      <span>{Math.round(searchProgress)}%</span>
                    </div>
                    <div className="w-full bg-neutral-100 rounded-full h-2.5 overflow-hidden">
                      <motion.div 
                        className="bg-blue-600 h-2.5 rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${searchProgress}%` }}
                        transition={{ ease: "linear", duration: 0.5 }}
                      />
                    </div>
                  </div>
                </motion.div>
              )}

              {result && !isSearching && (
                <motion.div
                  key="results"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-12"
                >
                  {/* Summary Section */}
                  <section className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-neutral-200/60">
                    <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                      <Info className="w-5 h-5 text-blue-600" />
                      Buying Advice
                    </h2>
                    <p className="text-neutral-700 leading-relaxed text-lg">
                      {result.summary}
                    </p>
                  </section>

                  {/* Filters & Sorting Bar */}
                  <section className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-neutral-200/60 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between mt-8">
                    <div className="flex flex-wrap items-center gap-3 md:gap-4">
                      <div className="flex items-center gap-2 text-neutral-700">
                        <Filter className="w-4 h-4" />
                        <span className="text-sm font-semibold">Filter:</span>
                      </div>
                      <select 
                        value={maxPrice} 
                        onChange={e => setMaxPrice(e.target.value ? Number(e.target.value) : '')}
                        className="bg-neutral-50 border border-neutral-200 text-neutral-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2 outline-none"
                      >
                        <option value="">Any Price</option>
                        <option value="50">Under $50</option>
                        <option value="100">Under $100</option>
                        <option value="200">Under $200</option>
                        <option value="500">Under $500</option>
                        <option value="1000">Under $1000</option>
                      </select>
                      <select 
                        value={minRating} 
                        onChange={e => setMinRating(e.target.value ? Number(e.target.value) : '')}
                        className="bg-neutral-50 border border-neutral-200 text-neutral-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2 outline-none"
                      >
                        <option value="">Any Rating</option>
                        <option value="4">4.0+ Stars</option>
                        <option value="4.5">4.5+ Stars</option>
                        <option value="4.8">4.8+ Stars</option>
                      </select>
                      <label className="flex items-center gap-2 text-sm text-neutral-700 cursor-pointer ml-1">
                        <input 
                          type="checkbox" 
                          checked={inStockOnly} 
                          onChange={e => setInStockOnly(e.target.checked)} 
                          className="w-4 h-4 rounded border-neutral-300 text-blue-600 focus:ring-blue-500" 
                        />
                        In Stock Only
                      </label>
                    </div>
                    <div className="flex items-center gap-2 text-neutral-700">
                      <ArrowUpDown className="w-4 h-4" />
                      <span className="text-sm font-semibold hidden md:inline">Sort:</span>
                      <select 
                        value={sortBy} 
                        onChange={e => setSortBy(e.target.value as any)}
                        className="bg-neutral-50 border border-neutral-200 text-neutral-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2 outline-none"
                      >
                        <option value="default">Recommended</option>
                        <option value="price_asc">Price: Low to High</option>
                        <option value="price_desc">Price: High to Low</option>
                        <option value="rating_desc">Rating: High to Low</option>
                      </select>
                    </div>
                  </section>

                  {displayGems}

                  {displayMainstream}

                  {/* Sources */}
                  {result.sources.length > 0 && (
                    <section className="pt-8 border-t border-neutral-200">
                      <h3 className="text-sm font-semibold text-neutral-500 uppercase tracking-wider mb-4">
                        Sources Analyzed
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {result.sources.map((source, index) => (
                          <a
                            key={index}
                            href={source.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs bg-white border border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50 text-neutral-600 px-3 py-1.5 rounded-lg transition-colors max-w-[300px]"
                          >
                            <span className="truncate">{source.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-50" />
                          </a>
                        ))}
                      </div>
                    </section>
                  )}
                </motion.div>
              )}
            </>
          )}
        </AnimatePresence>
      </main>

      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-3xl p-6 md:p-8 max-w-md w-full shadow-xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-2xl font-bold mb-4">Welcome to Product Scout</h2>
            <div className="space-y-4 mb-6 text-sm text-neutral-600">
              <p>To power the deep-web product research, this app requires a Google Gemini API key.</p>
              <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
                <h3 className="font-semibold text-blue-900 mb-2">How to get your free API key:</h3>
                <ol className="list-decimal list-inside space-y-1.5 text-blue-800">
                  <li>Go to <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="font-medium underline hover:text-blue-600">Google AI Studio</a>.</li>
                  <li>Sign in with your Google account.</li>
                  <li>Click on <strong>"Create API key"</strong>.</li>
                  <li>Copy the generated key and paste it below.</li>
                </ol>
              </div>
            </div>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl mb-6 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            <div className="flex justify-end gap-3">
              {localStorage.getItem('gemini_api_key') && (
                <button
                  onClick={() => setShowSettings(false)}
                  className="px-5 py-2.5 rounded-xl font-medium text-neutral-600 hover:bg-neutral-100 transition-colors"
                >
                  Cancel
                </button>
              )}
              <button
                onClick={() => {
                  if (apiKey.trim()) {
                    localStorage.setItem('gemini_api_key', apiKey);
                    setShowSettings(false);
                  }
                }}
                disabled={!apiKey.trim()}
                className="px-5 py-2.5 rounded-xl font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save & Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

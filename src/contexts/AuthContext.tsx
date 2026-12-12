import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  User, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

interface AuthContextType {
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
  error: string | null;
  signInWithGoogle: () => Promise<void>;
  signUpWithEmail: (email: string, pass: string, name: string) => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isAdmin: false,
  loading: true,
  error: null,
  signInWithGoogle: async () => {},
  signUpWithEmail: async () => {},
  signInWithEmail: async () => {},
  logout: async () => {},
  resetPassword: async () => {},
  clearError: () => {}
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      setUser(user);
      setIsAdmin(false);
      if (user) {
        // Every account has a users/{uid} record. New accounts start as BUYER;
        // only an existing admin (or the Firebase console) can grant ADMIN.
        try {
          const ref = doc(db, 'users', user.uid);
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            await setDoc(ref, { email: user.email || '', role: 'BUYER' });
          } else {
            setIsAdmin(snap.data()?.role === 'ADMIN');
          }
        } catch (err) {
          console.error('Could not load account role', err);
        }
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const getErrorMessage = (err: any) => {
    const code = err.code;
    switch (code) {
      case 'auth/email-already-in-use':
        return 'There is already a Luxe Doow account with this email. Please sign in.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/weak-password':
        return 'Please choose a password with at least 6 characters.';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'The email or password is not right. Please try again.';
      case 'auth/popup-blocked':
        return 'Your browser blocked the sign-in window. Please allow pop-ups for this site.';
      case 'auth/popup-closed-by-user':
        return 'The sign-in window was closed before finishing. Please try again.';
      case 'auth/cancelled-popup-request':
        return 'Another sign-in was already in progress. Please try again.';
      case 'auth/network-request-failed':
        return 'We could not reach the sign-in service. Please check your connection.';
      case 'auth/operation-not-allowed':
        return 'This sign-in method is not turned on yet.';
      case 'auth/unauthorized-domain':
        return 'This domain is not authorized for OAuth operations for your Firebase project. Please add it in the Firebase Console.';
      case 'auth/invalid-api-key':
        return 'Your Firebase API Key is invalid. Please check your configuration.';
      case 'auth/app-deleted':
        return 'The Firebase App was deleted or is not configured properly.';
      default:
        return `An authentication error occurred (${code}): ${err.message || 'Please retry or open in a new tab.'}`;
    }
  };

  const signInWithGoogle = async () => {
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      console.error("Error signing in with Google", err);
      const friendlyMessage = getErrorMessage(err);
      setError(friendlyMessage);
    }
  };

  const signUpWithEmail = async (email: string, pass: string, name: string) => {
    setError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      await updateProfile(cred.user, { displayName: name });
      await sendEmailVerification(cred.user);
    } catch (err: any) {
      setError(getErrorMessage(err));
      throw err;
    }
  };

  const signInWithEmail = async (email: string, pass: string) => {
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (err: any) {
      setError(getErrorMessage(err));
      throw err;
    }
  };

  const logout = async () => {
    setError(null);
    try {
      await signOut(auth);
    } catch (err) {
      console.error("Error signing out", err);
      setError('We could not sign you out. Please try again.');
    }
  };

  const resetPassword = async (email: string) => {
    setError(null);
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err: any) {
      setError(getErrorMessage(err));
      throw err;
    }
  };

  const clearError = () => setError(null);

  return (
    <AuthContext.Provider value={{ 
      user, 
      isAdmin,
      loading, 
      error, 
      signInWithGoogle, 
      signUpWithEmail, 
      signInWithEmail,
      logout, 
      resetPassword,
      clearError 
    }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

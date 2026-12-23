import { createContext, useContext, useEffect, useState } from 'react';
import { fetchProfile, Profile, watch } from '../lib/data';
import { supabase } from '../lib/supabase';

/** Compte connecté (authentification Supabase). */
export interface CurrentUser {
  uid: string;
  email: string;
}

export type UserData = Omit<Profile, 'id' | 'createdAt'>;

interface UserContextType {
  currentUser: CurrentUser | null;
  /** Profil (table `profiles`) du compte connecté */
  userData: UserData | null;
  isAdmin: boolean;
  loading: boolean;
}

const UserContext = createContext<UserContextType>({
  currentUser: null,
  userData: null,
  isAdmin: false,
  loading: true,
});

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileFor, setProfileFor] = useState<string | null>(null);

  useEffect(() => {
    const apply = (user: { id: string; email?: string } | null | undefined) => {
      // Même compte : on garde le même objet pour ne pas recharger les pages
      setCurrentUser((previous) =>
        !user ? null : previous?.uid === user.id ? previous : { uid: user.id, email: user.email || '' },
      );
      setAuthReady(true);
    };
    supabase.auth.getSession().then(({ data }) => apply(data.session?.user));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => apply(session?.user));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = currentUser?.uid;
  useEffect(() => {
    if (!uid) {
      setUserData(null);
      setProfileFor(null);
      return;
    }
    const done = (profile: Profile | null) => {
      setUserData(profile);
      setProfileFor(uid);
    };
    return watch('profiles', () => fetchProfile(uid), done, { onError: () => done(null) });
  }, [uid]);

  // Tant que le profil du compte connecté n'est pas chargé, on ne sait pas s'il est administrateur
  const loading = !authReady || Boolean(uid && profileFor !== uid);
  const isAdmin = Boolean(currentUser && userData?.role === 'admin');

  return (
    <UserContext.Provider value={{ currentUser, userData, isAdmin, loading }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  return useContext(UserContext);
}

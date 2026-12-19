import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { onValue, ref } from 'firebase/database';
import { auth, database } from '../firebase/firebaseConfig';

export interface UserData {
  name: string;
  surname: string;
  email: string;
  birthday: string;
  country: string;
  street: string;
  town: string;
  zipCode: string;
  mobileNumber: string;
  role: string;
}

interface UserContextType {
  currentUser: User | null;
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

/**
 * Les anciens comptes créés depuis le site utilisaient `city` et `phone` ;
 * le reste de l'application lit `town` et `mobileNumber`.
 */
const normalizeUserData = (data: Record<string, any> | null, user: User): UserData | null => {
  if (!data) return null;
  return {
    name: data.name || '',
    surname: data.surname || '',
    email: data.email || user.email || '',
    birthday: data.birthday || '',
    country: data.country || '',
    street: data.street || '',
    town: data.town || data.city || '',
    zipCode: data.zipCode || '',
    mobileNumber: data.mobileNumber || data.phone || '',
    role: data.role || 'client',
  };
};

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | undefined;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      unsubscribeProfile?.();
      unsubscribeProfile = undefined;
      setCurrentUser(user);

      if (!user) {
        setUserData(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      unsubscribeProfile = onValue(
        ref(database, `users/${user.uid}`),
        (snapshot) => {
          setUserData(normalizeUserData(snapshot.val(), user));
          setLoading(false);
        },
        (error) => {
          console.error('Erreur de lecture du profil :', error);
          setUserData(null);
          setLoading(false);
        },
      );
    });

    return () => {
      unsubscribeProfile?.();
      unsubscribeAuth();
    };
  }, []);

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

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { LogOut, RefreshCw, ShieldAlert, Smartphone } from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  type AdminRecord,
  type ClassLesson,
  type ContactSettings,
  type DeviceSession,
  type EnrolledEmail,
  type StudentProgress,
  type StudentReport,
  type Subject,
  type SupportThread,
  type UserProfile,
  type WorkspaceRoleView,
} from './types';
import { DEFAULT_SSLC_SUBJECTS } from './data/sslcSubjects';
import { getDeviceLabel, getOrCreateDeviceId } from './utils/deviceSession';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar, type NavItem } from './components/TopBar';
import { LandingView } from './components/LandingView';
import { StudentDashboard, type StudentTab } from './components/StudentDashboard';
import { AdminDashboard, type AdminTab } from './components/AdminDashboard';
import { ContactSupportView } from './components/ContactSupportView';

function EasySslcApp() {
  const localDeviceId = useMemo(() => getOrCreateDeviceId(), []);
  const localDeviceLabel = useMemo(() => getDeviceLabel(), []);

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isBootstrappedAdmin, setIsBootstrappedAdmin] = useState(false);
  const [roleView, setRoleView] = useState<WorkspaceRoleView>('student');

  const [myEnrollment, setMyEnrollment] = useState<EnrolledEmail | null>(null);
  const [enrollmentChecked, setEnrollmentChecked] = useState(false);
  const [contactSettings, setContactSettings] = useState<ContactSettings | null>(null);
  const [mySupportThread, setMySupportThread] = useState<SupportThread | null>(null);

  const [deviceSession, setDeviceSession] = useState<DeviceSession | null>(null);
  const [deviceSessionChecked, setDeviceSessionChecked] = useState(false);
  const [isClaimingDevice, setIsClaimingDevice] = useState(false);
  const [deviceActionError, setDeviceActionError] = useState<string | null>(null);
  const [wasReplacedByOtherDevice, setWasReplacedByOtherDevice] = useState(false);
  const hadLocalLockRef = useRef(false);
  const isSigningOutRef = useRef(false);

  const [studentTab, setStudentTab] = useState<StudentTab>('subjects');
  const [adminTab, setAdminTab] = useState<AdminTab>('classes');
  const [landingNav, setLandingNav] = useState<string>('overview');

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classes, setClasses] = useState<ClassLesson[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, StudentProgress>>({});
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allAdmins, setAllAdmins] = useState<AdminRecord[]>([]);
  const [enrollments, setEnrollments] = useState<EnrolledEmail[]>([]);
  const [allDeviceSessions, setAllDeviceSessions] = useState<DeviceSession[]>([]);
  const [supportThreads, setSupportThreads] = useState<SupportThread[]>([]);
  const [studentReports, setStudentReports] = useState<StudentReport[]>([]);

  // 1. Auth State & User Profile / Admin Role Initialization
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      setEnrollmentChecked(false);
      setMyEnrollment(null);
      setDeviceSession(null);
      setDeviceSessionChecked(false);
      setDeviceActionError(null);
      setWasReplacedByOtherDevice(false);
      hadLocalLockRef.current = false;

      if (!user) {
        isSigningOutRef.current = false;
        setUserProfile(null);
        setIsAdmin(false);
        setIsBootstrappedAdmin(false);
        setRoleView('student');
        setContactSettings(null);
        setMySupportThread(null);
        setSubjects([]);
        setClasses([]);
        setProgressMap({});
        setAllUsers([]);
        setAllAdmins([]);
        setEnrollments([]);
        setAllDeviceSessions([]);
        setSupportThreads([]);
        setStudentReports([]);
        setAuthReady(true);
        return;
      }

      try {
        // Ensure user document exists in /users/{uid}
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);

        if (!userSnap.exists()) {
          const newProfile: UserProfile = {
            uid: user.uid,
            displayName: (user.displayName || user.email?.split('@')[0] || 'Student').slice(0, 120),
            email: (user.email || '').trim().toLowerCase().slice(0, 200),
            photoURL: (user.photoURL || '').slice(0, 500),
            accessStatus: 'active',
          };
          await setDoc(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUserProfile(newProfile);
        } else {
          const data = userSnap.data() as UserProfile;
          setUserProfile(data);
          const nextName = (user.displayName || data.displayName || 'Student').slice(0, 120);
          const nextPhoto = (user.photoURL || '').slice(0, 500);
          if (nextName !== data.displayName || nextPhoto !== data.photoURL) {
            await updateDoc(userRef, {
              displayName: nextName,
              photoURL: nextPhoto,
              updatedAt: serverTimestamp(),
            });
          }
        }

        // Check Admin status
        const bootstrapped =
          Boolean(user.emailVerified) && user.email === BOOTSTRAPPED_ADMIN_EMAIL;
        let hasAdminDoc = false;
        if (!bootstrapped) {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          hasAdminDoc = adminSnap.exists();
        }
        const adminFlag = bootstrapped || hasAdminDoc;
        setIsBootstrappedAdmin(bootstrapped);
        setIsAdmin(adminFlag);
        setRoleView(adminFlag ? 'admin' : 'student');
        if (adminFlag) {
          setEnrollmentChecked(true);
          setDeviceSessionChecked(true);
        }

        // Auto-seed or sync the 8 Class 10 SSLC subjects on bootstrapped admin login
        if (bootstrapped) {
          const existingSubjectsSnap = await getDocs(collection(db, 'subjects'));
          const existingMap = new Map(
            existingSubjectsSnap.docs.map((d) => [d.id, d.data() as Subject])
          );
          for (const seed of DEFAULT_SSLC_SUBJECTS) {
            const existing = existingMap.get(seed.id);
            if (!existing) {
              await setDoc(doc(db, 'subjects', seed.id), {
                ...seed,
                createdBy: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else if (
              existing.chapterCount !== seed.chapterCount ||
              existing.description !== seed.description ||
              existing.title !== seed.title ||
              existing.malayalamTitle !== seed.malayalamTitle
            ) {
              await updateDoc(doc(db, 'subjects', seed.id), {
                title: seed.title,
                malayalamTitle: seed.malayalamTitle,
                description: seed.description,
                chapterCount: seed.chapterCount,
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
      } catch (err) {
        console.error('Initialization error:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // 2. Identity, Contact Settings & Enrollment Gate Listeners (for every signed-in user)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const unsubSelfUser = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`)
    );

    const unsubContact = onSnapshot(
      doc(db, 'settings', 'contact'),
      (snap) => {
        setContactSettings(snap.exists() ? (snap.data() as ContactSettings) : null);
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'settings/contact')
    );

    const unsubMyThread = onSnapshot(
      doc(db, 'supportThreads', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          setMySupportThread({
            ...(snap.data() as Omit<SupportThread, 'id'>),
            id: snap.id,
          });
        } else {
          setMySupportThread(null);
        }
      },
      (error) =>
        handleFirestoreError(error, OperationType.GET, `supportThreads/${firebaseUser.uid}`)
    );

    let unsubEnrollment = () => {};
    if (isAdmin) {
      setEnrollmentChecked(true);
    } else {
      const normalizedEmail = (firebaseUser.email || '').trim().toLowerCase();
      if (normalizedEmail) {
        unsubEnrollment = onSnapshot(
          doc(db, 'enrollments', normalizedEmail),
          (snap) => {
            setMyEnrollment(snap.exists() ? (snap.data() as EnrolledEmail) : null);
            setEnrollmentChecked(true);
          },
          (error) =>
            handleFirestoreError(error, OperationType.GET, `enrollments/${normalizedEmail}`)
        );
      } else {
        setMyEnrollment(null);
        setEnrollmentChecked(true);
      }
    }

    return () => {
      unsubSelfUser();
      unsubContact();
      unsubMyThread();
      unsubEnrollment();
    };
  }, [authReady, firebaseUser, isAdmin]);

  const isSuspended = !isAdmin && userProfile?.accessStatus === 'suspended';
  const isEnrolled = Boolean(myEnrollment && myEnrollment.status === 'active');
  const isStudentAllowedByEmail = !isAdmin && enrollmentChecked && isEnrolled && !isSuspended;

  // 2b. Single-Device Session Enforcement Listener (1 active device at a time per approved Gmail)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    if (isAdmin) {
      setDeviceSessionChecked(true);
      return;
    }

    if (!isStudentAllowedByEmail) {
      setDeviceSession(null);
      setDeviceSessionChecked(true);
      return;
    }

    const sessionRef = doc(db, 'deviceSessions', firebaseUser.uid);
    const normalizedEmail = (firebaseUser.email || '').trim().toLowerCase();

    const unsubDeviceSession = onSnapshot(
      sessionRef,
      async (snap) => {
        if (!snap.exists()) {
          setDeviceSession(null);
          if (isSigningOutRef.current || !normalizedEmail) {
            setDeviceSessionChecked(true);
            return;
          }

          // Automatically claim the single-device slot when none is currently active
          try {
            setIsClaimingDevice(true);
            setDeviceActionError(null);
            await setDoc(sessionRef, {
              uid: firebaseUser.uid,
              email: normalizedEmail,
              deviceId: localDeviceId,
              deviceLabel: localDeviceLabel,
              lastActiveAt: serverTimestamp(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            hadLocalLockRef.current = true;
            setWasReplacedByOtherDevice(false);
          } catch (err) {
            setDeviceActionError('Could not register this device session. Please try again.');
            handleFirestoreError(err, OperationType.CREATE, `deviceSessions/${firebaseUser.uid}`);
          } finally {
            setIsClaimingDevice(false);
            setDeviceSessionChecked(true);
          }
          return;
        }

        const data = snap.data() as DeviceSession;
        setDeviceSession(data);
        setDeviceSessionChecked(true);

        if (data.deviceId === localDeviceId) {
          hadLocalLockRef.current = true;
          setWasReplacedByOtherDevice(false);
        } else if (hadLocalLockRef.current) {
          // Another device just took over this Gmail account -> lock out immediately
          hadLocalLockRef.current = false;
          setWasReplacedByOtherDevice(true);
        }
      },
      (error) =>
        handleFirestoreError(error, OperationType.GET, `deviceSessions/${firebaseUser.uid}`)
    );

    return () => unsubDeviceSession();
  }, [
    authReady,
    firebaseUser,
    isAdmin,
    isStudentAllowedByEmail,
    localDeviceId,
    localDeviceLabel,
  ]);

  const hasSingleDeviceLock =
    isAdmin || Boolean(deviceSessionChecked && deviceSession?.deviceId === localDeviceId);
  const hasClassAccess = isAdmin || (isStudentAllowedByEmail && hasSingleDeviceLock);

  const handleClaimThisDevice = async () => {
    if (!firebaseUser) return;
    const normalizedEmail = (firebaseUser.email || '').trim().toLowerCase();
    if (!normalizedEmail) return;

    setIsClaimingDevice(true);
    setDeviceActionError(null);
    const sessionRef = doc(db, 'deviceSessions', firebaseUser.uid);

    try {
      if (deviceSession) {
        await updateDoc(sessionRef, {
          deviceId: localDeviceId,
          deviceLabel: localDeviceLabel,
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(sessionRef, {
          uid: firebaseUser.uid,
          email: normalizedEmail,
          deviceId: localDeviceId,
          deviceLabel: localDeviceLabel,
          lastActiveAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      hadLocalLockRef.current = true;
      setWasReplacedByOtherDevice(false);
    } catch (error) {
      // If the other device signed out right before updateDoc, create fresh session
      const message = error instanceof Error ? error.message : '';
      if (message.includes('not-found') || message.includes('No document to update')) {
        try {
          await setDoc(sessionRef, {
            uid: firebaseUser.uid,
            email: normalizedEmail,
            deviceId: localDeviceId,
            deviceLabel: localDeviceLabel,
            lastActiveAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hadLocalLockRef.current = true;
          setWasReplacedByOtherDevice(false);
          return;
        } catch (fallbackErr) {
          setDeviceActionError('Could not switch to this device. Please try again.');
          handleFirestoreError(fallbackErr, OperationType.WRITE, `deviceSessions/${firebaseUser.uid}`);
        }
      } else {
        setDeviceActionError('Could not switch to this device. Please try again.');
        handleFirestoreError(error, OperationType.UPDATE, `deviceSessions/${firebaseUser.uid}`);
      }
    } finally {
      setIsClaimingDevice(false);
    }
  };

  // 3. Classroom & Admin Catalog Listeners (only after email + single-device checks pass)
  useEffect(() => {
    if (!authReady || !firebaseUser || !hasClassAccess) {
      setSubjects([]);
      setClasses([]);
      setProgressMap({});
      return;
    }

    const subjectsQuery = isBootstrappedAdmin
      ? collection(db, 'subjects')
      : query(collection(db, 'subjects'), where('isActive', '==', true));

    const unsubSubjects = onSnapshot(
      subjectsQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<Subject, 'id'>),
          id: d.id,
        }));
        setSubjects(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'subjects')
    );

    const classesQuery = isBootstrappedAdmin
      ? collection(db, 'classes')
      : query(collection(db, 'classes'), where('status', '==', 'published'));

    const unsubClasses = onSnapshot(
      classesQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<ClassLesson, 'id'>),
          id: d.id,
        }));
        setClasses(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'classes')
    );

    const progressQuery = query(
      collection(db, 'progress'),
      where('userId', '==', firebaseUser.uid)
    );

    const unsubProgress = onSnapshot(
      progressQuery,
      (snapshot) => {
        const map: Record<string, StudentProgress> = {};
        snapshot.docs.forEach((d) => {
          map[d.id] = { ...(d.data() as Omit<StudentProgress, 'id'>), id: d.id };
        });
        setProgressMap(map);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'progress')
    );

    let unsubAllUsers = () => {};
    let unsubAllAdmins = () => {};
    let unsubAllEnrollments = () => {};
    let unsubAllDeviceSessions = () => {};
    let unsubSupportThreads = () => {};
    let unsubStudentReports = () => {};

    if (isBootstrappedAdmin) {
      unsubAllUsers = onSnapshot(
        collection(db, 'users'),
        (snapshot) => {
          setAllUsers(snapshot.docs.map((d) => d.data() as UserProfile));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'users')
      );

      unsubAllAdmins = onSnapshot(
        collection(db, 'admins'),
        (snapshot) => {
          setAllAdmins(snapshot.docs.map((d) => d.data() as AdminRecord));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'admins')
      );

      unsubAllEnrollments = onSnapshot(
        collection(db, 'enrollments'),
        (snapshot) => {
          setEnrollments(snapshot.docs.map((d) => d.data() as EnrolledEmail));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'enrollments')
      );

      unsubAllDeviceSessions = onSnapshot(
        collection(db, 'deviceSessions'),
        (snapshot) => {
          setAllDeviceSessions(snapshot.docs.map((d) => d.data() as DeviceSession));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'deviceSessions')
      );

      unsubSupportThreads = onSnapshot(
        collection(db, 'supportThreads'),
        (snapshot) => {
          setSupportThreads(
            snapshot.docs.map((d) => ({
              ...(d.data() as Omit<SupportThread, 'id'>),
              id: d.id,
            }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'supportThreads')
      );

      unsubStudentReports = onSnapshot(
        collection(db, 'studentReports'),
        (snapshot) => {
          setStudentReports(
            snapshot.docs.map((d) => ({
              ...(d.data() as Omit<StudentReport, 'id'>),
              id: d.id,
            }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'studentReports')
      );
    } else {
      const myReportsQuery = query(
        collection(db, 'studentReports'),
        where('uid', '==', firebaseUser.uid)
      );
      unsubStudentReports = onSnapshot(
        myReportsQuery,
        (snapshot) => {
          setStudentReports(
            snapshot.docs.map((d) => ({
              ...(d.data() as Omit<StudentReport, 'id'>),
              id: d.id,
            }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'studentReports')
      );
    }

    return () => {
      unsubSubjects();
      unsubClasses();
      unsubProgress();
      unsubAllUsers();
      unsubAllAdmins();
      unsubAllEnrollments();
      unsubAllDeviceSessions();
      unsubSupportThreads();
      unsubStudentReports();
    };
  }, [authReady, firebaseUser, hasClassAccess, isBootstrappedAdmin]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Could not complete Google Sign-In. Please allow popups and try again.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    isSigningOutRef.current = true;
    try {
      if (firebaseUser && !isAdmin && deviceSession?.deviceId === localDeviceId) {
        try {
          await deleteDoc(doc(db, 'deviceSessions', firebaseUser.uid));
        } catch {
          // Proceed with sign-out even if session doc was already cleared
        }
      }
      hadLocalLockRef.current = false;
      setWasReplacedByOtherDevice(false);
      await signOut(auth);
    } catch (error) {
      isSigningOutRef.current = false;
      console.error('Sign out error:', error);
    }
  };

  // Top Bar Configuration
  let navItems: NavItem[] = [];
  let activeNavId = '';
  let primaryActionLabel = 'Sign In';
  let onPrimaryAction = handleSignIn;

  if (!firebaseUser) {
    navItems = [
      { id: 'overview', label: 'Overview' },
      { id: 'subjects', label: 'Subjects' },
      { id: 'interfaces', label: 'Interfaces' },
      { id: 'login-section', label: 'Login' },
    ];
    activeNavId = landingNav;
    primaryActionLabel = isSigningIn ? 'Signing In...' : 'Sign In';
    onPrimaryAction = handleSignIn;
  } else if (isAdmin && roleView === 'admin') {
    navItems = [
      { id: 'classes', label: 'All Classes' },
      { id: 'add-class', label: 'Add Class' },
      { id: 'subjects', label: 'Subjects' },
      ...(isBootstrappedAdmin
        ? [
            { id: 'students', label: 'Students' },
            { id: 'reports', label: 'Complaints & Errors' },
            { id: 'support', label: 'Contact Us' },
          ]
        : []),
      { id: 'tutor', label: 'Vidya AI' },
    ];
    activeNavId = adminTab;
    primaryActionLabel = 'Sign Out';
    onPrimaryAction = handleSignOut;
  } else if (!isStudentAllowedByEmail) {
    navItems = [{ id: 'gate', label: 'Contact Us' }];
    activeNavId = 'gate';
    primaryActionLabel = 'Sign Out';
    onPrimaryAction = handleSignOut;
  } else if (!hasSingleDeviceLock) {
    navItems = [{ id: 'device-lock', label: 'Device Check' }];
    activeNavId = 'device-lock';
    primaryActionLabel = 'Sign Out';
    onPrimaryAction = handleSignOut;
  } else {
    navItems = [
      { id: 'subjects', label: 'Subjects' },
      { id: 'classroom', label: 'Watch Classes' },
      { id: 'progress', label: 'Progress' },
      { id: 'tutor', label: 'Vidya AI' },
      { id: 'reports', label: 'Complaints & Errors' },
      { id: 'support', label: 'Contact Us' },
    ];
    activeNavId = studentTab;
    primaryActionLabel = 'Sign Out';
    onPrimaryAction = handleSignOut;
  }

  const handleSelectNav = (id: string) => {
    if (!firebaseUser) {
      setLandingNav(id);
      const el = document.getElementById(id);
      el?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (isAdmin && roleView === 'admin') {
      setAdminTab(id as AdminTab);
      return;
    }
    if (!hasClassAccess) {
      return;
    }
    setStudentTab(id as StudentTab);
  };

  const handleLogoClick = () => {
    if (!firebaseUser) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (isAdmin && roleView === 'admin') {
      setAdminTab('classes');
    } else if (hasClassAccess) {
      setStudentTab('subjects');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-panel rounded-2xl px-8 py-6 text-center">
          <p className="font-display text-xl font-bold text-slate-800">Easy SSLC</p>
          <p className="text-sm text-slate-600 mt-1">Loading classroom...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-slate-800">
      <TopBar
        navItems={navItems}
        activeNavId={activeNavId}
        onSelectNav={handleSelectNav}
        primaryActionLabel={primaryActionLabel}
        onPrimaryAction={onPrimaryAction}
        onLogoClick={handleLogoClick}
        isLoggedIn={Boolean(firebaseUser)}
      />

      <main>
        {!firebaseUser ? (
          <LandingView
            onSignIn={handleSignIn}
            isSigningIn={isSigningIn}
            authError={authError}
          />
        ) : isAdmin && roleView === 'admin' ? (
          <AdminDashboard
            currentUserId={firebaseUser.uid}
            currentUserEmail={firebaseUser.email || ''}
            subjects={subjects}
            classes={classes}
            users={allUsers}
            admins={allAdmins}
            enrollments={enrollments}
            deviceSessions={allDeviceSessions}
            contactSettings={contactSettings}
            supportThreads={supportThreads}
            studentReports={studentReports}
            activeTab={adminTab}
            onTabChange={setAdminTab}
            onSwitchToStudentPreview={() => {
              setRoleView('student');
              setStudentTab('subjects');
            }}
          />
        ) : !enrollmentChecked ? (
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="glass-panel rounded-2xl px-8 py-6 text-center">
              <p className="font-display text-lg font-bold text-slate-800">Easy SSLC</p>
              <p className="text-sm text-slate-600 mt-1">Verifying your Gmail access...</p>
            </div>
          </div>
        ) : !isStudentAllowedByEmail ? (
          <ContactSupportView
            mode="gate"
            userId={firebaseUser.uid}
            userEmail={firebaseUser.email || ''}
            userName={userProfile?.displayName || firebaseUser.displayName || 'Student'}
            enrollmentStatus={
              isSuspended
                ? 'suspended'
                : myEnrollment?.status === 'revoked'
                ? 'revoked'
                : 'not_found'
            }
            contactSettings={contactSettings}
            supportThread={mySupportThread}
            onSwitchAccount={handleSignIn}
            onSignOut={handleSignOut}
          />
        ) : !deviceSessionChecked ? (
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="glass-panel rounded-2xl px-8 py-6 text-center">
              <p className="font-display text-lg font-bold text-slate-800">Easy SSLC</p>
              <p className="text-sm text-slate-600 mt-1">Checking active device session...</p>
            </div>
          </div>
        ) : !hasSingleDeviceLock ? (
          <div className="max-w-[680px] mx-auto px-4 sm:px-6 py-14">
            <div className="glass-panel rounded-2xl p-7 sm:p-9 space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-100/85 border border-amber-200/80 text-amber-800 flex items-center justify-center shrink-0">
                  {wasReplacedByOtherDevice ? (
                    <ShieldAlert className="w-6 h-6" />
                  ) : (
                    <Smartphone className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-semibold text-amber-800">
                    One Device at a Time · ഒരേസമയം ഒരു ഡിവൈസിൽ മാത്രം
                  </p>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-800 mt-1">
                    {wasReplacedByOtherDevice
                      ? 'Classroom Opened on Another Device'
                      : 'Account Already Active on Another Device'}
                  </h1>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    {wasReplacedByOtherDevice
                      ? `Your Gmail (${firebaseUser.email}) just started watching classes on ${deviceSession?.deviceLabel || 'another device'}. Only one device can watch Easy SSLC classes at a time.`
                      : `Your Gmail (${firebaseUser.email}) is currently active on ${deviceSession?.deviceLabel || 'another device'}. Only one device is allowed to watch classes at a time.`}
                  </p>
                  <p className="text-xs text-slate-600 mt-2">
                    നിങ്ങളുടെ ഇമെയിൽ ഐഡി ഒരേസമയം ഒരു ഡിവൈസിൽ മാത്രമേ ഉപയോഗിക്കാൻ സാധിക്കൂ. ഈ ഡിവൈസിൽ ക്ലാസ് കാണണമെങ്കിൽ താഴെ ക്ലിക്ക് ചെയ്യുക.
                  </p>
                </div>
              </div>

              <div className="glass-subsurface rounded-xl p-4 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>
                  Active now:{' '}
                  <strong className="text-slate-800">
                    {deviceSession?.deviceLabel || 'Other Device'}
                  </strong>
                </span>
                <span>
                  This device: <strong className="text-slate-800">{localDeviceLabel}</strong>
                </span>
              </div>

              {deviceActionError && (
                <p className="text-xs text-red-800 bg-red-100/80 border border-red-200/80 rounded-xl px-4 py-2.5">
                  {deviceActionError}
                </p>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={isClaimingDevice}
                  onClick={handleClaimThisDevice}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] disabled:opacity-60 transition-colors cursor-pointer shadow-[0_3px_12px_-2px_rgba(44,94,168,0.35)]"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>
                    {isClaimingDevice
                      ? 'Switching Device...'
                      : 'Use This Device Instead (Disconnect Other)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-slate-700 glass-subsurface rounded-xl hover:bg-white/65 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out Here</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <StudentDashboard
            userProfile={userProfile}
            userId={firebaseUser.uid}
            userEmail={firebaseUser.email || ''}
            subjects={subjects}
            classes={classes}
            progressMap={progressMap}
            contactSettings={contactSettings}
            supportThread={mySupportThread}
            studentReports={studentReports}
            activeTab={studentTab}
            onTabChange={setStudentTab}
            isAdminPreview={isAdmin && roleView === 'student'}
            onExitPreview={() => setRoleView('admin')}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <EasySslcApp />
    </ErrorBoundary>
  );
}

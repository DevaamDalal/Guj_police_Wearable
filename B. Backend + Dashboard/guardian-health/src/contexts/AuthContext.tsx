import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { User } from '@/types/auth';
import { api, clearViewScope as clearViewScopeStorage, setViewScope as setViewScopeStorage, type ViewScope } from '@/lib/api';
import { queryKeys } from '@/lib/query';

interface AuthContextType {
  user: User | null;
  sessionUser: User | null;
  login: (identifier: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  setViewScope: (scope: ViewScope) => Promise<void>;
  clearViewScope: () => Promise<void>;
  forgotPassword: (emailOrBadgeId: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  isScopedView: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: queryKeys.auth.session,
    queryFn: api.auth.me,
    retry: false,
  });

  const loginMutation = useMutation({
    mutationFn: ({ identifier, password }: { identifier: string; password: string }) =>
      api.auth.login(identifier, password),
  });

  const logoutMutation = useMutation({
    mutationFn: api.auth.logout,
  });

  const forgotPasswordMutation = useMutation({
    mutationFn: api.auth.forgotPassword,
  });

  const user = (sessionQuery.data?.user ?? null) as User | null;
  const sessionUser = (sessionQuery.data?.sessionUser ?? null) as User | null;
  const isLoading = sessionQuery.isLoading;

  useEffect(() => {
    const handler = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.session });
    };

    window.addEventListener('view-scope-changed', handler);
    return () => {
      window.removeEventListener('view-scope-changed', handler);
    };
  }, [queryClient]);

  const login = async (identifier: string, password: string) => {
    try {
      clearViewScopeStorage();
      const response = await loginMutation.mutateAsync({ identifier, password });
      queryClient.setQueryData(queryKeys.auth.session, {
        user: response.user,
        sessionUser: response.user,
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.auth.session });
      return true;
    } catch {
      return false;
    }
  };

  const logout = async () => {
    try {
      await logoutMutation.mutateAsync();
    } finally {
      clearViewScopeStorage();
      queryClient.setQueryData(queryKeys.auth.session, {
        user: null,
        sessionUser: null,
      });
    }
  };

  const forgotPassword = async (emailOrBadgeId: string) => {
    try {
      const response = await forgotPasswordMutation.mutateAsync(emailOrBadgeId);
      return {
        success: true,
        message: response.message,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || 'Failed to send reset password email',
      };
    }
  };

  const setViewScope = async (scope: ViewScope) => {
    setViewScopeStorage(scope);
    await queryClient.invalidateQueries({ queryKey: queryKeys.auth.session });
  };

  const clearViewScope = async () => {
    clearViewScopeStorage();
    await queryClient.invalidateQueries({ queryKey: queryKeys.auth.session });
  };

  if (isLoading) {
    return null;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        sessionUser,
        login,
        logout,
        forgotPassword,
        setViewScope,
        clearViewScope,
        isScopedView: !!user?.isScopedView,
        isAuthenticated: !!sessionUser,
        isLoading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
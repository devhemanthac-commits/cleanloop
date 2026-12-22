import React from 'react';
import { useApp } from '../../hooks/useAppContext';
import { WorkspaceLayout } from '../../components/layout/WorkspaceLayout';

export function RoleAwareWorkspace({
  title,
  forcedMode,
  children,
}: {
  title?: string;
  forcedMode?: 'contributor' | 'student' | 'faculty' | 'admin';
  children: React.ReactNode;
}) {
  const { session } = useApp();
  const role = session?.user?.role;
  const mode: 'contributor' | 'student' | 'faculty' | 'admin' =
    forcedMode ||
    (role === 'admin'
      ? 'admin'
      : role === 'faculty'
        ? 'faculty'
        : role === 'student'
          ? 'student'
          : 'contributor');

  return (
    <WorkspaceLayout title={title} mode={mode}>
      {children}
    </WorkspaceLayout>
  );
}

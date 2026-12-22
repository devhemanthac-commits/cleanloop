import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import { Alert, Button, Card, Field, Input, StatusBadge } from '../../components/ui/primitives';

export function StudentProfilePage() {
  const queryClient = useQueryClient();
  const [studentUsn, setStudentUsn] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [nssUnit, setNssUnit] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const query = useQuery({
    queryKey: ['student-profile-view'],
    queryFn: () =>
      apiFetch<{
        membership: {
          institutional_email: string;
          college_name: string;
          nss_unit_code: string;
          team_name: string | null;
          faculty_name: string | null;
          student_usn: string;
          department: string;
          academic_year: string;
          nss_unit: string;
          status: string;
          enrollment_method: string;
        } | null;
      }>('/api/student/dashboard'),
  });

  useEffect(() => {
    const m = query.data?.membership;
    if (m) {
      setStudentUsn(m.student_usn || '');
      setDepartment(m.department || '');
      setAcademicYear(m.academic_year || '');
      setNssUnit(m.nss_unit || '');
    }
  }, [query.data]);

  const m = query.data?.membership;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      await apiFetch('/api/student/profile', {
        method: 'PATCH',
        body: JSON.stringify({ studentUsn, department, academicYear, nssUnit }),
      });
      await queryClient.invalidateQueries({ queryKey: ['student-profile-view'] });
      setMsg('Academic profile details updated.');
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <RoleAwareWorkspace title="NSS Student Profile">
      <div className="mx-auto max-w-3xl space-y-6">
        {msg && <Alert variant="success">{msg}</Alert>}
        {err && <Alert variant="danger">{err}</Alert>}

        <Card variant="sage" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">Verified Institutional Affiliation</h2>
            {m?.status && <StatusBadge status={m.status} />}
          </div>
          <p className="text-sm">
            <strong>College:</strong> {m?.college_name} ({m?.nss_unit_code})
          </p>
          <p className="text-sm">
            <strong>Verified Institutional Email:</strong> {m?.institutional_email}
          </p>
          <p className="text-sm">
            <strong>Assigned Team:</strong> {m?.team_name || 'Pending faculty assignment'} ·{' '}
            <strong>Coordinator:</strong> {m?.faculty_name || 'Assigned faculty'}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Verification status, college affiliation, and team leadership are faculty-controlled and cannot be edited by students.
          </p>
        </Card>

        <Card>
          <form onSubmit={handleSave} className="space-y-4">
            <h3 className="text-lg font-bold">Academic Details</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Student ID / USN (if required by unit)" htmlFor="sp-usn">
                <Input id="sp-usn" value={studentUsn} onChange={(e) => setStudentUsn(e.target.value)} />
              </Field>
              <Field label="Department" htmlFor="sp-dept">
                <Input id="sp-dept" value={department} onChange={(e) => setDepartment(e.target.value)} />
              </Field>
              <Field label="Academic Year" htmlFor="sp-year">
                <Input id="sp-year" value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} />
              </Field>
              <Field label="NSS Sub-Unit" htmlFor="sp-unit">
                <Input id="sp-unit" value={nssUnit} onChange={(e) => setNssUnit(e.target.value)} />
              </Field>
            </div>
            <Button type="submit" loading={saving}>
              Update Academic Fields
            </Button>
          </form>
        </Card>
      </div>
    </RoleAwareWorkspace>
  );
}

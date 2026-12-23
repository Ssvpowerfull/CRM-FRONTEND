'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { apiRequest } from '@/lib/api'
import { toast } from 'sonner'
import { displayRoleName } from '@/lib/roleLabels'
import { Users, Eye, UserPlus } from 'lucide-react'
import Link from 'next/link'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Checkbox } from '@/components/ui/checkbox'

type ExecutiveManager = {
  _id: string
  name: string
  email: string
  phone?: string
  mobile?: string
  department?: string
  employeeCount?: number
}

type Employee = {
  _id: string
  name: string
  email: string
  role: string
  assignedCity?: string
  assignedArea?: string
  executiveManagerId?: string | { _id?: string; name?: string } | null
}

const BDE_ROLES = new Set(['Executive', 'Sales BDE', 'Employee', 'BDE'])

const managerIdOf = (value: Employee['executiveManagerId']) => {
  if (!value) return ''
  if (typeof value === 'object') return String(value._id || '')
  return String(value)
}

const managerNameOf = (value: Employee['executiveManagerId']) => {
  if (value && typeof value === 'object') return value.name || ''
  return ''
}

export default function ExecutiveManagersPage() {
  const router = useRouter()
  const [managers, setManagers] = useState<ExecutiveManager[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [assignDialogOpen, setAssignDialogOpen] = useState(false)
  const [selectedManager, setSelectedManager] = useState<ExecutiveManager | null>(null)
  const [employees, setEmployees] = useState<Employee[]>([])
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([])
  const [assigning, setAssigning] = useState(false)

  useEffect(() => {
    loadManagers()
  }, [])

  const loadManagers = async () => {
    setLoading(true)
    try {
      const data = await apiRequest<ExecutiveManager[]>('/executive-managers')
      setManagers(Array.isArray(data) ? data : [])
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load Zonal Managers')
    } finally {
      setLoading(false)
    }
  }

  const openAssignDialog = async (manager: ExecutiveManager) => {
    setSelectedManager(manager)
    setSelectedEmployeeIds([])
    setAssignDialogOpen(true)
    try {
      const allEmployees = await apiRequest<Employee[]>('/employees?isActive=true')
      const bdes = (Array.isArray(allEmployees) ? allEmployees : []).filter((emp) => BDE_ROLES.has(emp.role))
      setEmployees(bdes)
      setSelectedEmployeeIds(
        bdes.filter((emp) => managerIdOf(emp.executiveManagerId) === String(manager._id)).map((emp) => emp._id)
      )
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load employees')
    }
  }

  const handleAssignEmployees = async () => {
    if (!selectedManager) return

    setAssigning(true)
    try {
      await apiRequest(`/executive-managers/${selectedManager._id}/assign-employees`, {
        method: 'PUT',
        body: JSON.stringify({ employeeIds: selectedEmployeeIds }),
      })
      toast.success(
        `Saved ${selectedEmployeeIds.length} BDE(s) under ${selectedManager.name}`
      )
      setAssignDialogOpen(false)
      loadManagers()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to assign employees')
    } finally {
      setAssigning(false)
    }
  }

  const filteredManagers = managers.filter(
    (manager) =>
      String(manager.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      String(manager.email || '').toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-2xl md:text-3xl font-semibold text-neutral-900">Zonal Managers</h1>
      </div>

      <Card className="p-4 md:p-6 bg-neutral-50 border border-neutral-200">
        <div className="mb-4">
          <Input
            placeholder="Search Zonal Managers..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="max-w-md bg-white"
          />
        </div>

        {loading ? (
          <div className="text-center py-8 text-neutral-500">Loading…</div>
        ) : filteredManagers.length === 0 ? (
          <div className="text-center py-8 text-neutral-500">
            No Zonal Managers found.{' '}
            <Link href="/dashboard/employees/new" className="text-blue-600 underline">
              Add New Employee
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredManagers.map((manager) => (
              <Card key={manager._id} className="p-4 bg-white border border-neutral-200">
                <div className="mb-3">
                  <h3 className="font-semibold text-lg">{manager.name}</h3>
                  <p className="text-sm text-neutral-600">{manager.email}</p>
                  {manager.phone && <p className="text-sm text-neutral-600">{manager.phone}</p>}
                  {manager.department && (
                    <p className="text-sm text-neutral-500">{manager.department}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 mb-3">
                  <Users className="w-4 h-4 text-neutral-500" />
                  <span className="text-sm">{manager.employeeCount || 0} Employees</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      router.push(`/dashboard/executive-managers/${manager._id}/dashboard`)
                    }
                  >
                    <Eye className="w-4 h-4 mr-1" />
                    View Dashboard
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => openAssignDialog(manager)}>
                    <UserPlus className="w-4 h-4 mr-1" />
                    Assign Employees
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>

      <Dialog open={assignDialogOpen} onOpenChange={setAssignDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Assign Employees to {selectedManager?.name}</DialogTitle>
            <DialogDescription>
              Checked BDEs stay with this Zonal Manager. Uncheck to remove them. Saving writes the assignment to the live database.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 max-h-[400px] overflow-y-auto">
            {employees.length === 0 ? (
              <div className="text-center py-4">
                <p className="text-sm text-neutral-500 mb-2">No BDEs found</p>
                <div className="flex gap-2 justify-center">
                  <Link href="/dashboard/employees/active">
                    <Button variant="outline" size="sm">
                      View All Employees
                    </Button>
                  </Link>
                  <Link href="/dashboard/employees/new">
                    <Button variant="outline" size="sm">
                      Create New Employee
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              employees.map((employee) => {
                const assignedTo = managerIdOf(employee.executiveManagerId)
                const takenBy =
                  assignedTo && assignedTo !== String(selectedManager?._id)
                    ? managerNameOf(employee.executiveManagerId) || 'another Zonal Manager'
                    : ''
                return (
                <div
                  key={employee._id}
                  className="flex items-center space-x-2 p-2 border rounded hover:bg-neutral-50"
                >
                  <Checkbox
                    checked={selectedEmployeeIds.includes(employee._id)}
                    onCheckedChange={(checked) => {
                      if (checked) {
                        setSelectedEmployeeIds([...selectedEmployeeIds, employee._id])
                      } else {
                        setSelectedEmployeeIds(
                          selectedEmployeeIds.filter((id) => id !== employee._id)
                        )
                      }
                    }}
                  />
                  <div className="flex-1">
                    <p className="font-medium">{employee.name}</p>
                    <p className="text-sm text-neutral-600">
                      {employee.email} •{' '}
                      {displayRoleName(employee.role)}
                    </p>
                    {takenBy ? <p className="text-xs text-amber-700">Currently with {takenBy}</p> : null}
                  </div>
                </div>
                )
              })
            )}
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setAssignDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAssignEmployees}
              disabled={assigning}
            >
              {assigning ? 'Saving…' : `Save ${selectedEmployeeIds.length} BDE(s)`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

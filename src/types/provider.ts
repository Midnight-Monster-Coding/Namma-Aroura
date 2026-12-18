export type Role = 'provider' | 'admin'
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended'

export interface UserProfile {
  uid: string
  displayName: string
  email: string
  role: Role
  village: string
  businessName: string
  phoneNumber: string
  serviceArea: string
  description: string
  approvalStatus: ApprovalStatus
  createdAt: number
  isDemo?: boolean
}
export interface ProviderRegistrationInput {
  displayName: string
  businessName: string
  email: string
  password: string
  village: string
  phoneNumber: string
  serviceArea: string
  description: string
}

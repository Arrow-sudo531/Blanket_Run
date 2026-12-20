import type { components } from './api.gen'

type Schemas = components['schemas']

export type Me = Schemas['Me']
export type ItemType = Schemas['ItemType']
export type UrgencyLevel = Schemas['UrgencyLevel']
export type Delivery = Schemas['Delivery']
export type DeliveryStatus = Schemas['DeliveryStatus']
export type DeliveryProblem = Schemas['DeliveryProblem']
export type DeliveryPlace = Schemas['DeliveryPlace']
export type DisruptionType = Schemas['DisruptionType']
export type ReportDisruption = Schemas['ReportDisruption']
export type ReasonedStep = Schemas['ReasonedStep']
export type VersionedStep = Schemas['VersionedStep']
export type ReallocationPlan = Schemas['ReallocationPlan']
export type Volunteer = Schemas['Volunteer']
export type UpdateOwnVolunteer = Schemas['UpdateOwnVolunteer']
export type VehicleType = Schemas['VehicleType']
export type VolunteerApplicant = Schemas['VolunteerApplicant']
export type VolunteerApplication = Schemas['VolunteerApplication']
export type VerificationCode = Schemas['VerificationCode']
export type DeliveryReceipt = Schemas['DeliveryReceipt']
export type ApiErrorBody = Schemas['Error']

export interface Page<T> {
  items: T[]
  nextCursor: string | null
}

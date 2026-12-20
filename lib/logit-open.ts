// The event another surface dispatches to open the record sheet, pre-filled
// (app/dashboard/components/LogIt listens). Its own file so a control inside
// the save strip — which the sheet itself renders — can ask for the sheet
// without importing the sheet.
export const LOGIT_OPEN_EVENT = 'dryline:logit-open'

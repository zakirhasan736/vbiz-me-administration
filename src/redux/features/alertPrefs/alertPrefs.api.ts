import { api } from '@/redux/api/api'

/** Card-owner alert switches (Settings → Notifications). All on by default. */
export type OwnerAlertPrefs = { email: boolean; sms: boolean; push: boolean }

type Envelope<T> = { data: T }

const alertPrefsApi = api.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getOwnerAlertPrefs: builder.query<OwnerAlertPrefs, void>({
      query: () => '/auth/alert-preferences',
      transformResponse: (res: Envelope<OwnerAlertPrefs>) => res.data,
      providesTags: [{ type: 'auth', id: 'ALERT_PREFS' }],
    }),
    updateOwnerAlertPrefs: builder.mutation<OwnerAlertPrefs, Partial<OwnerAlertPrefs>>({
      query: (body) => ({ url: '/auth/alert-preferences', method: 'PATCH', body }),
      transformResponse: (res: Envelope<OwnerAlertPrefs>) => res.data,
      async onQueryStarted(patch, { dispatch, queryFulfilled }) {
        // Flip the switch right away; roll back if the server refuses.
        const undo = dispatch(
          alertPrefsApi.util.updateQueryData('getOwnerAlertPrefs', undefined, (draft) => {
            Object.assign(draft, patch)
          })
        )
        try {
          await queryFulfilled
        } catch {
          undo.undo()
        }
      },
      invalidatesTags: [{ type: 'auth', id: 'ALERT_PREFS' }],
    }),
  }),
})

export const { useGetOwnerAlertPrefsQuery, useUpdateOwnerAlertPrefsMutation } = alertPrefsApi

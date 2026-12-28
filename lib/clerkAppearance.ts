/**
 * Clerk draws sign-in, profile and household management itself. These values
 * put those screens on BaerVault's palette and type scale; layout and glass
 * live in app/styles/clerk.css. The colours are CSS variables, so they follow
 * the light and dark themes without a second configuration.
 */
export const clerkAppearance = {
  variables: {
    colorPrimary: "var(--app-accent)",
    colorPrimaryForeground: "var(--workspace-on-primary)",
    colorBackground: "var(--app-surface)",
    colorForeground: "var(--app-text-strong)",
    colorMuted: "var(--app-surface-raised)",
    colorMutedForeground: "var(--app-text-muted)",
    colorNeutral: "var(--app-text-strong)",
    colorInput: "var(--app-surface)",
    colorInputForeground: "var(--app-text-strong)",
    colorDanger: "var(--money-negative)",
    colorSuccess: "var(--money-positive)",
    colorRing: "var(--app-focus)",
    borderRadius: "0.5rem",
    fontFamily: "var(--font-system)",
    fontFamilyButtons: "var(--font-system)",
    // 12 / 14 / 20 / 24px: steps of the shared type scale.
    fontSize: { xs: "0.75rem", sm: "0.75rem", md: "0.875rem", lg: "1.25rem", xl: "1.5rem" },
  },
  options: { socialButtonsPlacement: "top", socialButtonsVariant: "blockButton" },
} as const;

/** The app says "household" everywhere, so Clerk's "organization" screens do too. */
export const clerkLocalization = {
  formFieldInputPlaceholder__organizationName: "Household name",
  formFieldInputPlaceholder__organizationSlug: "my-household",
  createOrganization: { title: "Create household", formButtonSubmit: "Create household" },
  organizationList: {
    action__createOrganization: "Create household",
    createOrganization: "Create household",
    titleWithoutPersonal: "Choose a household",
  },
  organizationProfile: {
    navbar: { title: "Household", description: "Manage your household." },
    profilePage: {
      successMessage: "The household has been updated.",
      dangerSection: {
        leaveOrganization: {
          title: "Leave household",
          messageLine1: "Are you sure you want to leave this household? You will lose access to its shared data.",
          successMessage: "You have left the household.",
        },
        deleteOrganization: {
          title: "Delete household",
          messageLine1: "Are you sure you want to delete this household?",
          successMessage: "You have deleted the household.",
        },
      },
    },
  },
};

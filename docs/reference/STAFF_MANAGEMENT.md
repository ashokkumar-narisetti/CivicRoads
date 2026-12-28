# Staff management

Use Officers to switch between municipal officers, field engineers and contractors. Search or filter by status, availability and municipality. View / edit provides contact details, workload and complaint links.

- Create an officer with employee ID, name, email, phone, designation, optional joining date, municipality and optional ward. Supply a strong initial password of at least 15 characters through a secure provisioning process or use the invitation flow with configured mail. Stored passwords cannot be displayed. Recovery requires confirmation and a working mail provider.
- Status, availability and jurisdiction have separate controls. Leave and unavailability prevent new automatic assignments. Transfer open complaints first. Suspension, deactivation, email changes and jurisdiction changes revoke relevant sessions. Use the assignment history to review previous owners.
- Engineers reuse FIELD_ENGINEER and have no portal. A missing email uses a hidden, non-routable directory identifier. Engineers must cover the complaint ward or the municipality as a whole.
- Contractors have a primary municipality and optional additional service areas. Record vendor ID, contact person, address, email and phone. Only active, available providers serving the complaint location appear in the officer picker. Transfer active work before removing its coverage or disabling the provider.

Profile changes require the current password. Updating the administrator email revokes existing sessions. The existing password change, sign out and all-device logout remain available.

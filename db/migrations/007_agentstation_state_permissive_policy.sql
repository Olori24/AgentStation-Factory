-- Repair the initial state-store policy without weakening tenant isolation.
-- PostgreSQL requires at least one permissive policy; restrictive policies
-- only narrow rows admitted by permissive policies and cannot admit rows alone.
DROP POLICY IF EXISTS agentstation_state_tenant_access ON agentstation_state;
CREATE POLICY agentstation_state_tenant_access
  ON agentstation_state
  AS PERMISSIVE
  FOR ALL
  TO PUBLIC
  USING (organization_id = current_setting('app.organization_id', true))
  WITH CHECK (organization_id = current_setting('app.organization_id', true));

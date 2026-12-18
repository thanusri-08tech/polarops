-- ============================================================================
-- POLAROPS Migration 001: Atomic Inventory Transaction RPC
-- Non-destructive migration. Run in Supabase SQL Editor.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.process_inventory_transaction(
  p_item_id uuid,
  p_transaction_type text,
  p_quantity numeric,
  p_expedition_id uuid DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_role text;
  v_current_qty numeric;
  v_new_qty numeric;
  v_tx_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = v_user_id;
  IF v_role IS NULL OR v_role NOT IN ('super_admin', 'logistics_officer', 'asset_manager', 'expedition_manager') THEN
    RAISE EXCEPTION 'Insufficient permissions to perform inventory transactions';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than zero';
  END IF;

  SELECT quantity INTO v_current_qty
  FROM public.inventory_items
  WHERE id = p_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory item not found';
  END IF;

  v_current_qty := COALESCE(v_current_qty, 0);

  IF p_transaction_type = 'stock_in' THEN
    v_new_qty := v_current_qty + p_quantity;
  ELSIF p_transaction_type IN ('stock_out', 'transfer') THEN
    IF v_current_qty < p_quantity THEN
      RAISE EXCEPTION 'Insufficient stock: available %, requested %', v_current_qty, p_quantity;
    END IF;
    v_new_qty := v_current_qty - p_quantity;
  ELSIF p_transaction_type = 'adjustment' THEN
    v_new_qty := p_quantity;
  ELSE
    RAISE EXCEPTION 'Invalid transaction type: %', p_transaction_type;
  END IF;

  UPDATE public.inventory_items
  SET quantity = v_new_qty,
      updated_at = now()
  WHERE id = p_item_id;

  INSERT INTO public.inventory_transactions (
    inventory_item_id,
    transaction_type,
    quantity,
    expedition_id,
    performed_by,
    notes
  ) VALUES (
    p_item_id,
    p_transaction_type,
    p_quantity,
    p_expedition_id,
    v_user_id,
    p_notes
  )
  RETURNING id INTO v_tx_id;

  RETURN jsonb_build_object(
    'transaction_id', v_tx_id,
    'previous_quantity', v_current_qty,
    'new_quantity', v_new_qty
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_inventory_transaction(uuid, text, numeric, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_inventory_transaction(uuid, text, numeric, uuid, text) TO authenticated;

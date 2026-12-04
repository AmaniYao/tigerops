DO $$
DECLARE v text; def text; opts text[];
BEGIN
  FOREACH v IN ARRAY ARRAY['debt_lines','customer_balances'] LOOP
    SELECT pg_get_viewdef(('public.'||v)::regclass, true), c.reloptions INTO def, opts
      FROM pg_class c WHERE c.oid = ('public.'||v)::regclass;
    def := regexp_replace(def, 'CURRENT_DATE', '((now() AT TIME ZONE ''Africa/Blantyre''))::date', 'g');
    EXECUTE format('CREATE OR REPLACE VIEW public.%I AS %s', v, def);
    IF opts IS NOT NULL THEN
      EXECUTE format('ALTER VIEW public.%I SET (%s)', v, array_to_string(opts, ','));
    END IF;
  END LOOP;
END $$;
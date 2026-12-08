-- Foto de perfil: bucket privado; cada persona solo escribe en su carpeta (uid/avatar.jpg).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', false, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 1048576, allowed_mime_types = ARRAY['image/jpeg'];

CREATE POLICY "Avatars: leer la propia" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Avatars: admin lee todas" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND public.is_admin(auth.uid()));
CREATE POLICY "Avatars: subir la propia" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text AND name = auth.uid()::text || '/avatar.jpg');
CREATE POLICY "Avatars: reemplazar la propia" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text AND name = auth.uid()::text || '/avatar.jpg');
CREATE POLICY "Avatars: borrar la propia" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

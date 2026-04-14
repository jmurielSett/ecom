/**
 * useCart — wrapper sobre los procedimientos tRPC del carrito.
 *
 * El backend gestiona el carrito (cookie cart_session para invitados,
 * userId para autenticados). Este hook expone helpers de alto nivel.
 */
import { useQueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { trpc } from '../lib/trpc';

export function useCart() {
  const qc = useQueryClient();

  const cartQuery = trpc.cart.get.useQuery(undefined, {
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: getQueryKey(trpc.cart.get) });
  };

  const addMutation = trpc.cart.add.useMutation({ onSuccess: invalidate });
  const updateMutation = trpc.cart.updateItem.useMutation({ onSuccess: invalidate });
  const removeMutation = trpc.cart.removeItem.useMutation({ onSuccess: invalidate });
  const clearMutation = trpc.cart.clear.useMutation({ onSuccess: invalidate });

  const cart = cartQuery.data ?? null;
  const itemCount = cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;

  return {
    cart,
    itemCount,
    isLoading: cartQuery.isLoading,

    addItem: (variantId: string, quantity = 1) =>
      addMutation.mutateAsync({ variantId, quantity }),

    updateItem: (variantId: string, quantity: number) =>
      updateMutation.mutateAsync({ variantId, quantity }),

    removeItem: (variantId: string) =>
      removeMutation.mutateAsync({ variantId }),

    clearCart: () => clearMutation.mutateAsync(),

    isAdding: addMutation.isPending,
    isUpdating: updateMutation.isPending,
    isRemoving: removeMutation.isPending,
  };
}

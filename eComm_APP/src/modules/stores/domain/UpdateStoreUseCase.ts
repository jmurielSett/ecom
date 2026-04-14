import { ForbiddenError, StoreNotFoundError } from '../../../shared/errors';
import type { IStoreRepository, IUserStoreRoleRepository, StoreRecord, StoreRole, UpdateStoreInput } from './IStoreRepository';

/** Roles que pueden modificar la configuración de la tienda */
const MANAGE_ROLES: StoreRole[] = ['OWNER', 'STAFF'];

export class UpdateStoreUseCase {
  constructor(
    private readonly storeRepo: IStoreRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(
    actorId: string,
    storeId: string,
    input: UpdateStoreInput,
  ): Promise<StoreRecord> {
    const store = await this.storeRepo.findById(storeId);
    if (!store) {
      throw new StoreNotFoundError(storeId);
    }

    const role = await this.roleRepo.getRole(actorId, storeId);

    // CUSTOMER o sin rol → denegado
    if (!role || !MANAGE_ROLES.includes(role)) {
      throw new ForbiddenError();
    }

    return this.storeRepo.update(storeId, input);
  }
}

import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { of, switchMap } from 'rxjs';
import { GetModuleAndSubModuleDTO } from '../../../core/models/auth-response.model';
import { AuthSession } from '../../../core/services/auth-session';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { SaasApi } from './saas-api';
import { ApplicationRole, PosTenantUser, SecondaryUserWithModules } from './saas.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, ConfirmDialog],
  selector: 'app-usuarios-roles-page',
  styleUrl: './saas-pages.scss',
  templateUrl: './usuarios-roles-page.html',
})
export class UsuariosRolesPage implements OnInit {
  private readonly api = inject(SaasApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly activeTab = signal<'COLABORADORES' | 'POS'>('COLABORADORES');
  protected readonly secondaryUsers = signal<SecondaryUserWithModules[]>([]);
  protected readonly roles = signal<ApplicationRole[]>([]);
  protected readonly posUsers = signal<PosTenantUser[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected readonly planModules = computed<GetModuleAndSubModuleDTO[]>(
    () => this.authSession.session()?.getModuleDTO ?? [],
  );

  // Full-page inline form mode: NONE | CREATE | EDIT_USER | EDIT_PERMISSIONS
  protected readonly formMode = signal<'NONE' | 'CREATE' | 'EDIT_USER' | 'EDIT_PERMISSIONS'>('NONE');
  protected editingUser: SecondaryUserWithModules | null = null;

  // Create / edit collaborator fields
  protected firstName = '';
  protected lastName = '';
  protected email = '';
  protected activeFlag = true;
  protected selectedRoleId: number | null = null;
  protected selectedModuleIds = new Set<number>();

  // Confirm status toggle on POS tenant user
  protected readonly togglePosTarget = signal<PosTenantUser | null>(null);

  ngOnInit(): void {
    this.loadRoles();
    this.loadSecondaryUsers();
    this.loadPosUsers();
  }

  protected switchTab(tab: 'COLABORADORES' | 'POS'): void {
    this.activeTab.set(tab);
    this.formMode.set('NONE');
    this.error.set('');
  }

  protected loadSecondaryUsers(): void {
    const adminId = this.adminUserId();
    if (!adminId) {
      this.error.set('La sesión no contiene el identificador del titular de la cuenta.');
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.api
      .getSecondaryUsersWithModules(adminId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.secondaryUsers.set(rows);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(this.messageOf(err, 'No fue posible consultar los colaboradores SaaS.'));
        },
      });
  }

  protected loadPosUsers(): void {
    this.api
      .listPosUsers()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.posUsers.set(rows),
        error: () => {},
      });
  }

  protected openCreate(): void {
    this.editingUser = null;
    this.firstName = '';
    this.lastName = '';
    this.email = '';
    this.activeFlag = true;
    const defaultRole = this.roles().find((r) => r.description.toLowerCase().includes('cajero')) ?? this.roles()[0];
    this.selectedRoleId = defaultRole?.idApplicationRole ?? null;
    this.selectedModuleIds = new Set<number>();
    const ventasMod = this.planModules().find((m) => m.path === '/ventas');
    if (ventasMod) this.selectedModuleIds.add(ventasMod.idModulo);
    this.error.set('');
    this.notice.set('');
    this.formMode.set('CREATE');
  }

  protected openEditUser(item: SecondaryUserWithModules): void {
    this.editingUser = item;
    this.firstName = item.secondUser.name || '';
    this.lastName = item.secondUser.lastName || '';
    this.email = item.secondUser.email || '';
    this.activeFlag = item.secondUser.active !== false;
    this.error.set('');
    this.notice.set('');
    this.formMode.set('EDIT_USER');
  }

  protected openEditPermissions(item: SecondaryUserWithModules): void {
    this.editingUser = item;
    const currentRole = item.modules.find((m) => m.primarySecondaryRole?.applicationRole)?.primarySecondaryRole?.applicationRole;
    this.selectedRoleId = currentRole?.idApplicationRole ?? (this.roles()[0]?.idApplicationRole ?? null);
    this.selectedModuleIds = new Set(
      item.modules
        .filter((m) => m.active !== false && m.module?.idModulo)
        .map((m) => m.module!.idModulo),
    );
    this.error.set('');
    this.notice.set('');
    this.formMode.set('EDIT_PERMISSIONS');
  }

  protected closeForm(): void {
    if (this.saving()) return;
    this.formMode.set('NONE');
    this.editingUser = null;
    this.error.set('');
  }

  protected isModuleSelected(idModulo: number): boolean {
    return this.selectedModuleIds.has(idModulo);
  }

  protected toggleModule(idModulo: number, checked: boolean): void {
    if (checked) {
      this.selectedModuleIds.add(idModulo);
    } else {
      this.selectedModuleIds.delete(idModulo);
    }
  }

  protected roleLabelOf(item: SecondaryUserWithModules): string {
    const role = item.modules.find((m) => m.primarySecondaryRole?.applicationRole)?.primarySecondaryRole?.applicationRole;
    return role?.description || 'Sin rol asignado';
  }

  protected activeModuleNamesOf(item: SecondaryUserWithModules): string[] {
    return item.modules
      .filter((m) => m.active !== false && m.module)
      .map((m) => m.module!.title || m.module!.moduloName || `#${m.module!.idModulo}`);
  }

  protected submitCreate(): void {
    const adminId = this.adminUserId();
    if (!adminId) return;
    if (!this.firstName.trim() || !this.lastName.trim() || !this.email.trim()) {
      this.error.set('Nombre, apellido y correo electrónico son obligatorios.');
      return;
    }
    if (!this.selectedRoleId) {
      this.error.set('Selecciona un rol para el colaborador.');
      return;
    }
    const moduleIds = Array.from(this.selectedModuleIds);
    if (!moduleIds.length) {
      this.error.set('Selecciona al menos un módulo permitido para el usuario.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const roleId = Number(this.selectedRoleId);

    this.api
      .createSecondaryUserWithRole(adminId, roleId, {
        name: this.firstName.trim(),
        lastName: this.lastName.trim(),
        email: this.email.trim().toLowerCase(),
        active: true,
      })
      .pipe(
        switchMap((created) =>
          this.api.assignRole({
            idUser: adminId,
            idSecondUser: created.idSecondUser,
            idApplicationRole: roleId,
            active: true,
          }),
        ),
        switchMap((roleRow) =>
          roleRow?.idPrimarySecondaryRole
            ? this.api.assignModules({
                idPrimarySecondaryRole: roleRow.idPrimarySecondaryRole,
                moduleIds,
                active: true,
              })
            : of('Rol asignado.'),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.formMode.set('NONE');
          this.notice.set(
            `Usuario “${this.firstName.trim()} ${this.lastName.trim()}” aprovisionado en Keycloak y módulos asignados. Se envió correo con credenciales iniciales.`,
          );
          this.loadSecondaryUsers();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.messageOf(err, 'No fue posible crear el usuario secundario.'));
        },
      });
  }

  protected submitEditUser(): void {
    if (!this.editingUser || this.saving()) return;
    if (!this.firstName.trim() || !this.lastName.trim() || !this.email.trim()) {
      this.error.set('Nombre, apellido y correo son obligatorios.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.api
      .updateSecondaryUser(this.editingUser.secondUser.idSecondUser, {
        name: this.firstName.trim(),
        lastName: this.lastName.trim(),
        email: this.email.trim().toLowerCase(),
        active: this.activeFlag,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.formMode.set('NONE');
          this.notice.set('Datos del usuario secundario actualizados.');
          this.loadSecondaryUsers();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.messageOf(err, 'No fue posible actualizar el usuario secundario.'));
        },
      });
  }

  protected submitPermissions(): void {
    const adminId = this.adminUserId();
    if (!this.editingUser || !adminId || this.saving()) return;
    if (!this.selectedRoleId) {
      this.error.set('Selecciona un rol.');
      return;
    }
    const moduleIds = Array.from(this.selectedModuleIds);
    if (!moduleIds.length) {
      this.error.set('Debes dejar al menos un módulo asignado.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.api
      .assignRole({
        idUser: adminId,
        idSecondUser: this.editingUser.secondUser.idSecondUser,
        idApplicationRole: Number(this.selectedRoleId),
        active: true,
      })
      .pipe(
        switchMap((roleRow) =>
          this.api.assignModules({
            idPrimarySecondaryRole: roleRow.idPrimarySecondaryRole,
            moduleIds,
            active: true,
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.formMode.set('NONE');
          this.notice.set('Rol y módulos actualizados correctamente. El cambio aplicará en el próximo inicio de sesión del usuario.');
          this.loadSecondaryUsers();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(this.messageOf(err, 'No fue posible actualizar los permisos del usuario.'));
        },
      });
  }

  protected confirmTogglePosUser(): void {
    const user = this.togglePosTarget();
    if (!user || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .togglePosUserStatus(user.id, !user.activo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.togglePosTarget.set(null);
          this.notice.set(`Usuario POS “${updated.nombre}” ${updated.activo ? 'activado' : 'inactivado'}.`);
          this.loadPosUsers();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.togglePosTarget.set(null);
          this.error.set(this.messageOf(err, 'No fue posible actualizar el estado del usuario en POS.'));
        },
      });
  }

  private loadRoles(): void {
    this.api
      .getApplicationRoles()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.roles.set(rows.filter((r) => r.active !== false)),
        error: () => {},
      });
  }

  private adminUserId(): number | null {
    const id = this.authSession.session()?.idUser;
    return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
  }

  private messageOf(err: unknown, fallback: string): string {
    if (err instanceof Error && err.message) {
      return err.message;
    }
    return httpErrorMessage(err, fallback);
  }
}

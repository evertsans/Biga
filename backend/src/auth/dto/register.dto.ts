import { CreateCustomerDto } from '../../users/dto/create-customer.dto';

/**
 * Cadastro público: sempre cria um CUSTOMER e usa as mesmas regras de
 * validação do cadastro feito pelos atendentes.
 */
export class RegisterDto extends CreateCustomerDto {}

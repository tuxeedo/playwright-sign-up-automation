import { faker } from '@faker-js/faker';
import { createInbox, Inbox } from './tempInbox';

export interface TestData {
  firstName: string; lastName: string; email: string; password: string;
  npMobile: string; company: string; address: string;
  inbox: Inbox;
}

export const PASSWORD = 'Partner@2026!';

export async function generateTestData(): Promise<TestData> {
  const firstName = faker.person.firstName();
  const lastName = faker.person.lastName();
  const username = `${firstName}.${lastName}${faker.number.int({ min: 1000, max: 99999 })}`;

  // Signup cannot finish without a real inbox, so fail here with the reason.
  const inbox = await createInbox(username);
  console.log(`Disposable inbox (${inbox.api}): ${inbox.address}`);

  return {
    firstName, lastName,
    email: inbox.address,
    password: PASSWORD,
    npMobile: '98' + faker.string.numeric(8),
    company: faker.company.name(),
    address: faker.location.streetAddress(),
    inbox,
  };
}

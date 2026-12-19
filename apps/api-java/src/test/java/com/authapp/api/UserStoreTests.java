package com.authapp.api;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@Transactional // undoes each test's changes
class UserStoreTests {

	@Autowired
	UserStore users;

	@Test
	void usernamesMatchInAnyCase() {
		UserStore.User bob = users.add("Bob", "hash").orElseThrow();

		assertThat(users.add("bob", "other hash")).isEmpty();
		assertThat(users.find("BOB")).contains(bob);
		assertThat(bob.username()).isEqualTo("Bob");
	}

	@Test
	void newUsersGetTheLowestRole() {
		assertThat(users.add("Bob", "hash").orElseThrow().role()).isEqualTo(Role.user);
	}

	@Test
	void lastAdminCannotBeRemoved() {
		long bob = users.add("Bob", "hash").orElseThrow().id();
		long eve = users.add("Eve", "hash").orElseThrow().id();
		assertThat(users.setRole(bob, Role.admin)).isTrue();

		assertThat(users.setRole(bob, Role.support)).isFalse();
		assertThat(users.delete(bob)).isFalse();
		assertThat(users.setRole(bob, Role.admin)).isTrue(); // no change, so it's allowed

		assertThat(users.setRole(eve, Role.admin)).isTrue();
		assertThat(users.setRole(bob, Role.support)).isTrue();
		assertThat(users.delete(eve)).isFalse();
	}

}

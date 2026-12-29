package com.fahimzahin.gitscope.dto;

import java.util.List;

public record OrganizationMembers(List<String> members, boolean truncated) {}
